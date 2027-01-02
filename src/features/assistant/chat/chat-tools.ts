import "server-only";
import { tool, type ToolSet } from "ai";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/lib/supabase/database.types";
import { ASSISTANT_TOOL_REGISTRY } from "../tools/registry";
import { buildStatsCardFromToolResult, buildStudentChoicesCard } from "./chat-card-builders";
import type { ChatSourceLink, ChatStructuredCard, ChatToolTraceItem } from "./types";

export type PdfFillCallback = (params: {
  supabase: SupabaseClient<Database>; actorUserId: string; studentId: string;
  templateId: string; applicationId?: string | null; saveToStudentFile?: boolean;
}) => Promise<{
  templateId: string; templateName: string; answeredCount: number;
  totalQuestions: number; missingFields: Array<unknown>; warnings: Array<unknown>;
}>;

export interface ChatToolCollector {
  traces: ChatToolTraceItem[];
  sources: ChatSourceLink[];
  cards: ChatStructuredCard[];
}

const NO_REPLY_RE = /(no-?reply|noreply|ne-?pas-?repondre|do-?not-?reply)/i;

function isToolErrorResult(result: unknown): boolean {
  return Boolean(result && typeof result === "object" && "error" in (result as Record<string, unknown>) && (result as Record<string, unknown>).error);
}

function extractIds(val: unknown): string[] {
  if (!val || typeof val !== "object") return [];
  const obj = val as Record<string, unknown>;
  const ids: string[] = [];
  if (typeof obj.id === "string") ids.push(obj.id);
  if (typeof obj.student_id === "string") ids.push(obj.student_id);
  if (Array.isArray(obj.candidates)) {
    for (const c of obj.candidates.slice(0, 4)) {
      const id = (c as { id?: unknown } | null)?.id;
      if (typeof id === "string") ids.push(id);
    }
  }
  return Array.from(new Set(ids)).slice(0, 8);
}

function collectStudentSource(r: { student?: { id?: string; first_name?: string; last_name?: string } }, collector: ChatToolCollector) {
  if (!r.student?.id) return;
  const label = `${r.student.first_name ?? ""} ${r.student.last_name ?? ""}`.trim() || "Student";
  collector.sources.push({ label, href: `/students/${r.student.id}`, kind: "student" });
}

function collectStatsSource(toolName: string, result: unknown, collector: ChatToolCollector) {
  collector.sources.push({ label: "Statistics", href: "/statistics", kind: "statistics" });
  const card = buildStatsCardFromToolResult(toolName, result);
  if (card) collector.cards.push(card);
}

function collectCatalogSource(
  toolName: string,
  r: { university?: { id?: string; name?: string }; centre?: { id?: string; name?: string } },
  collector: ChatToolCollector,
): boolean {
  if (toolName === "get_university" && r.university?.id) {
    collector.sources.push({ label: r.university.name ?? "University", href: `/universities/${r.university.id}`, kind: "university" });
    return true;
  }
  if (toolName === "get_training_centre" && r.centre?.id) {
    collector.sources.push({ label: r.centre.name ?? "Training centre", href: `/training-centres/${r.centre.id}`, kind: "university" });
    return true;
  }
  return false;
}

function collectSourcesAndCards(toolName: string, result: unknown, collector: ChatToolCollector) {
  if (!result || typeof result !== "object") return;
  const r = result as { student?: { id?: string; first_name?: string; last_name?: string }; university?: { id?: string; name?: string }; centre?: { id?: string; name?: string } };
  if (toolName === "get_student_file") return collectStudentSource(r, collector);
  if (collectCatalogSource(toolName, r, collector)) return;
  if (toolName === "agency_stats" || toolName === "refusal_patterns") return collectStatsSource(toolName, result, collector);
  if (toolName === "find_student") {
    const choiceCard = buildStudentChoicesCard(result);
    if (choiceCard) collector.cards.push(choiceCard);
  }
}

function makeListPdfFormsTool(supabase: SupabaseClient<Database>, collector: ChatToolCollector, onToolEvent?: (n: string, s: "running" | "done" | "error") => void) {
  return tool({
    description: "List active PDF form templates (id, name, form_type, mapping_status) so you can pass templateId to fill_student_pdf_form.",
    inputSchema: z.object({ query: z.string().max(120).optional() }),
    execute: async ({ query }) => {
      onToolEvent?.("list_pdf_forms", "running");
      let q = supabase.from("pdf_form_templates").select("id, name, form_type, mapping_status").eq("is_active", true).order("created_at", { ascending: false }).limit(25);
      if (query?.trim()) q = q.ilike("name", `%${query.trim()}%`);
      const { data, error } = await q;
      if (error) {
        collector.traces.push({ toolName: "list_pdf_forms", status: "error", summaryLine: "list_pdf_forms failed", entityIds: [] });
        onToolEvent?.("list_pdf_forms", "error");
        return { error: `Search failed: ${error.message}` };
      }
      collector.traces.push({ toolName: "list_pdf_forms", status: "done", summaryLine: `${(data ?? []).length} forms`, entityIds: (data ?? []).map((f) => f.id).slice(0, 6) });
      onToolEvent?.("list_pdf_forms", "done");
      return { forms: data ?? [] };
    },
  });
}

function makeProposeEmailDraftTool(supabase: SupabaseClient<Database>, collector: ChatToolCollector, onToolEvent?: (n: string, s: "running" | "done" | "error") => void) {
  return tool({
    description: "Propose a draft email card. Server fills recipient from sourceEmailId or universityId contacts (never invent an email address). NEVER sends emails.",
    inputSchema: z.object({
      subject: z.string().min(1).max(200),
      body: z.string().min(1).max(4000),
      language: z.enum(["fr", "en", "ar"]).default("fr"),
      sourceEmailId: z.string().uuid().nullable().optional(),
      universityId: z.string().uuid().nullable().optional(),
    }),
    execute: async (input) => {
      onToolEvent?.("propose_email_draft", "running");
      let recipient = "";
      if (input.sourceEmailId) {
        const { data } = await supabase.from("emails").select("sender").eq("id", input.sourceEmailId).eq("is_restricted", false).maybeSingle();
        recipient = data?.sender ?? "";
      } else if (input.universityId) {
        const { data } = await supabase.from("university_contacts").select("email").eq("university_id", input.universityId).eq("is_active", true).not("email", "is", null).limit(1).maybeSingle();
        recipient = data?.email ?? "";
      }
      const finalRecipient = recipient || "[recipient email]";
      const isNoReply = NO_REPLY_RE.test(finalRecipient);
      collector.cards.push({ kind: "email_draft", recipient: finalRecipient, language: input.language, subject: input.subject, body: input.body, sourceEmailId: input.sourceEmailId ?? null, isNoReply });
      collector.traces.push({ toolName: "propose_email_draft", status: "done", summaryLine: "draft ready", entityIds: input.sourceEmailId ? [input.sourceEmailId] : [] });
      onToolEvent?.("propose_email_draft", "done");
      return { recipient: finalRecipient, isNoReply, status: "draft_created_not_sent" };
    },
  });
}

function makePdfFillTool(params: { supabase: SupabaseClient<Database>; actorUserId: string; collector: ChatToolCollector; fillPdfForm: PdfFillCallback; onToolEvent?: (n: string, s: "running" | "done" | "error") => void }) {
  return tool({
    description: "Fill a PDF form template for a student using IDs only (never saves without a staff click). Call list_pdf_forms first if templateId is unknown.",
    inputSchema: z.object({ studentId: z.string().uuid(), templateId: z.string().uuid(), applicationId: z.string().uuid().nullable().optional() }),
    execute: async (input) => {
      params.onToolEvent?.("fill_student_pdf_form", "running");
      try {
        const res = await params.fillPdfForm({ supabase: params.supabase, actorUserId: params.actorUserId, studentId: input.studentId, templateId: input.templateId, applicationId: input.applicationId, saveToStudentFile: false });
        const previewHref = `/students/${input.studentId}/forms?templateId=${encodeURIComponent(res.templateId)}`;
        params.collector.cards.push({ kind: "pdf_form", templateId: res.templateId, templateName: res.templateName, studentId: input.studentId, answeredCount: res.answeredCount, totalQuestions: res.totalQuestions, missingCount: res.missingFields.length, warningsCount: res.warnings.length, previewHref });
        params.collector.sources.push({ label: res.templateName, href: previewHref, kind: "form" });
        params.collector.traces.push({ toolName: "fill_student_pdf_form", status: "done", summaryLine: `${res.answeredCount}/${res.totalQuestions}`, entityIds: [input.studentId, res.templateId] });
        params.onToolEvent?.("fill_student_pdf_form", "done");
        return { templateName: res.templateName, answeredCount: res.answeredCount, totalQuestions: res.totalQuestions, missingCount: res.missingFields.length, warningsCount: res.warnings.length, previewHref };
      } catch (err) {
        params.collector.traces.push({ toolName: "fill_student_pdf_form", status: "error", summaryLine: "fill_student_pdf_form failed", entityIds: [] });
        params.onToolEvent?.("fill_student_pdf_form", "error");
        return { error: `Search failed: ${err instanceof Error ? err.message : "Fill failed"}` };
      }
    },
  });
}

export function buildSessionChatTools(params: { supabase: SupabaseClient<Database>; actorUserId: string; collector: ChatToolCollector; fillPdfForm?: PdfFillCallback; onToolEvent?: (n: string, s: "running" | "done" | "error") => void }): ToolSet {
  const out: ToolSet = {};
  for (const reg of ASSISTANT_TOOL_REGISTRY) {
    out[reg.name] = tool({
      description: reg.description, inputSchema: reg.inputSchema,
      execute: async (input) => {
        params.onToolEvent?.(reg.name, "running");
        try {
          const result = await reg.execute({ supabase: params.supabase }, input);
          const failed = isToolErrorResult(result);
          params.collector.traces.push({ toolName: reg.name, status: failed ? "error" : "done", summaryLine: failed ? `${reg.name} failed` : reg.name, entityIds: failed ? [] : extractIds(result) });
          if (!failed) collectSourcesAndCards(reg.name, result, params.collector);
          params.onToolEvent?.(reg.name, failed ? "error" : "done");
          return failed ? { error: `The search failed: ${String((result as { error: unknown }).error)}` } : result;
        } catch (err) {
          params.collector.traces.push({ toolName: reg.name, status: "error", summaryLine: `${reg.name} failed`, entityIds: [] });
          params.onToolEvent?.(reg.name, "error");
          return { error: `The search failed: ${err instanceof Error ? err.message : "Tool failed"}` };
        }
      },
    });
  }
  out.list_pdf_forms = makeListPdfFormsTool(params.supabase, params.collector, params.onToolEvent);
  out.propose_email_draft = makeProposeEmailDraftTool(params.supabase, params.collector, params.onToolEvent);
  if (params.fillPdfForm) out.fill_student_pdf_form = makePdfFillTool({ ...params, fillPdfForm: params.fillPdfForm });
  return out;
}
