import "server-only";
import { tool, type ToolSet } from "ai";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/lib/supabase/database.types";
import { ASSISTANT_TOOL_REGISTRY } from "../tools/registry";
import type { ChatPdfFormCard, ChatSourceLink, ChatToolTraceItem } from "./types";

export type PdfFillCallback = (params: {
  supabase: SupabaseClient<Database>;
  actorUserId: string;
  studentId: string;
  templateId: string;
  applicationId?: string | null;
  saveToStudentFile?: boolean;
}) => Promise<{
  templateId: string;
  templateName: string;
  answeredCount: number;
  totalQuestions: number;
  missingFields: Array<unknown>;
  warnings: Array<unknown>;
}>;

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

function formatStudentLabel(s: { first_name?: string; last_name?: string }): string {
  return `${s.first_name ?? ""} ${s.last_name ?? ""}`.trim() || "Student";
}

function collectSourcesFromResult(toolName: string, result: unknown, out: ChatSourceLink[]) {
  if (!result || typeof result !== "object") return;
  const r = result as { student?: { id?: string; first_name?: string; last_name?: string }; university?: { id?: string; name?: string } };
  if (toolName === "get_student_file" && r.student?.id) {
    out.push({ label: formatStudentLabel(r.student), href: `/students/${r.student.id}`, kind: "student" });
  } else if (toolName === "get_university" && r.university?.id) {
    out.push({ label: r.university.name ?? "University", href: `/universities/${r.university.id}`, kind: "university" });
  } else if (toolName === "agency_stats" || toolName === "refusal_patterns") {
    out.push({ label: "Statistics", href: "/statistics", kind: "statistics" });
  }
}

export interface ChatToolCollector {
  traces: ChatToolTraceItem[];
  sources: ChatSourceLink[];
  pdfCards: ChatPdfFormCard[];
}

function makePdfFillTool(params: { supabase: SupabaseClient<Database>; actorUserId: string; collector: ChatToolCollector; fillPdfForm: PdfFillCallback; onToolEvent?: (toolName: string, status: "running" | "done" | "error") => void }) {
  return tool({
    description: "Fill a PDF form template for a student using IDs only (never saves without a staff click). Returns summary counts and preview link.",
    inputSchema: z.object({ studentId: z.string().uuid(), templateId: z.string().uuid(), applicationId: z.string().uuid().nullable().optional() }),
    execute: async (input) => {
      params.onToolEvent?.("fill_student_pdf_form", "running");
      try {
        const res = await params.fillPdfForm({ supabase: params.supabase, actorUserId: params.actorUserId, studentId: input.studentId, templateId: input.templateId, applicationId: input.applicationId, saveToStudentFile: false });
        const card: ChatPdfFormCard = { kind: "pdf_form", templateId: res.templateId, templateName: res.templateName, studentId: input.studentId, answeredCount: res.answeredCount, totalQuestions: res.totalQuestions, missingCount: res.missingFields.length, warningsCount: res.warnings.length, previewHref: `/students/${input.studentId}/forms` };
        params.collector.pdfCards.push(card);
        params.collector.sources.push({ label: res.templateName, href: card.previewHref, kind: "form" });
        params.collector.traces.push({ toolName: "fill_student_pdf_form", status: "done", summaryLine: `${res.answeredCount}/${res.totalQuestions}`, entityIds: [input.studentId, res.templateId] });
        params.onToolEvent?.("fill_student_pdf_form", "done");
        return { templateName: res.templateName, answeredCount: res.answeredCount, totalQuestions: res.totalQuestions, missingCount: res.missingFields.length, warningsCount: res.warnings.length, previewHref: card.previewHref };
      } catch (err) {
        params.collector.traces.push({ toolName: "fill_student_pdf_form", status: "error", summaryLine: "fill_student_pdf_form failed", entityIds: [] });
        params.onToolEvent?.("fill_student_pdf_form", "error");
        return { error: `PDF form fill failed: ${err instanceof Error ? err.message : "Fill failed"}` };
      }
    },
  });
}

export function buildSessionChatTools(params: { supabase: SupabaseClient<Database>; actorUserId: string; collector: ChatToolCollector; fillPdfForm?: PdfFillCallback; onToolEvent?: (toolName: string, status: "running" | "done" | "error") => void }): ToolSet {
  const out: ToolSet = {};
  for (const reg of ASSISTANT_TOOL_REGISTRY) {
    out[reg.name] = tool({
      description: reg.description,
      inputSchema: reg.inputSchema,
      execute: async (input) => {
        params.onToolEvent?.(reg.name, "running");
        try {
          const result = await reg.execute({ supabase: params.supabase }, input);
          params.collector.traces.push({ toolName: reg.name, status: "done", summaryLine: reg.name, entityIds: extractIds(result) });
          collectSourcesFromResult(reg.name, result, params.collector.sources);
          params.onToolEvent?.(reg.name, "done");
          return result;
        } catch (err) {
          params.collector.traces.push({ toolName: reg.name, status: "error", summaryLine: `${reg.name} failed`, entityIds: [] });
          params.onToolEvent?.(reg.name, "error");
          return { error: `Search failed: ${err instanceof Error ? err.message : "Tool failed"}` };
        }
      },
    });
  }
  if (params.fillPdfForm) out.fill_student_pdf_form = makePdfFillTool({ ...params, fillPdfForm: params.fillPdfForm });
  return out;
}
