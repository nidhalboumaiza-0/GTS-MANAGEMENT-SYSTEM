import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { parseStudentNoteItems } from "../notes-builder";

export interface AssistantToolContext {
  supabase: SupabaseClient<Database>;
}

export const findStudentInput = z.object({
  query: z.string().trim().min(1).max(120),
});

export async function findStudentTool(ctx: AssistantToolContext, input: z.infer<typeof findStudentInput>) {
  const { data, error } = await ctx.supabase.rpc("search_students", {
    p_tab: "all",
    p_q: input.query,
    p_page: 1,
    p_page_size: 10,
  });
  if (error) return { error: `search_students failed: ${error.message}` };
  const items = (((data as { items?: Array<Record<string, unknown>> } | null)?.items) ?? []);
  return {
    ambiguous: items.length > 1,
    candidates: items.map((s) => ({
      id: String(s.id ?? ""),
      firstName: String(s.first_name ?? ""),
      lastName: String(s.last_name ?? ""),
      nameAr: typeof s.name_ar === "string" ? s.name_ar : null,
      status: String(s.status ?? ""),
      countryCode: typeof s.country_code === "string" ? s.country_code : null,
      levelCode: typeof s.level_code === "string" ? s.level_code : null,
    })),
  };
}

export const studentIdInput = z.object({
  studentId: z.string().uuid(),
});

function formatSafeDocumentRow(d: {
  status: string;
  year_label: string | null;
  is_required: boolean;
  needs_translation: boolean;
  origin: string;
  excluded_at: string | null;
  excluded_reason: string | null;
  student_files: unknown;
  document_types: unknown;
}) {
  const dt = d.document_types as { code?: string; name_fr?: string } | null;
  const sf = d.student_files as { kind?: string } | null;
  return {
    code: dt?.code ?? "",
    label: dt?.name_fr ?? "",
    fileKind: sf?.kind ?? "application",
    origin: d.origin,
    isRequired: d.is_required,
    needsTranslation: d.needs_translation,
    excluded: Boolean(d.excluded_at),
    excludedReason: d.excluded_reason ?? null,
    status: d.excluded_at ? "not_asked" : d.status,
    yearLabel: d.year_label,
  };
}

export async function getStudentFileTool(ctx: AssistantToolContext, input: z.infer<typeof studentIdInput>) {
  const [stuRes, docsRes, appsRes, tasksRes] = await Promise.all([
    ctx.supabase
      .from("students")
      .select("id, first_name, last_name, name_ar, status, registered_on, passport_expiry, countries(code, name_fr), levels(code, name_fr), study_fields(code, name_fr)")
      .eq("id", input.studentId)
      .maybeSingle(),
    ctx.supabase
      .from("student_documents")
      .select("status, year_label, is_required, needs_translation, origin, excluded_at, excluded_reason, student_files(kind), document_types!inner(code, name_fr, is_sensitive)")
      .eq("student_id", input.studentId),
    ctx.supabase
      .from("applications")
      .select("id, status, applied_on, universities!applications_university_id_fkey(name), university_programs(name)")
      .eq("student_id", input.studentId)
      .limit(25),
    ctx.supabase
      .from("student_tasks")
      .select("id, title, task_type, due_date, done_at")
      .eq("student_id", input.studentId)
      .order("due_date", { ascending: true, nullsFirst: false })
      .limit(20),
  ]);
  const firstErr = stuRes.error ?? docsRes.error ?? appsRes.error ?? tasksRes.error;
  if (firstErr) return { error: `get_student_file failed: ${firstErr.message}` };
  if (!stuRes.data) return { found: false };

  // Never include sensitive documents (Rule 22), passport_number, photo_path, fee receipts, or credentials
  const safeDocs = (docsRes.data ?? [])
    .filter((d) => !(d.document_types as { is_sensitive?: boolean } | null)?.is_sensitive)
    .map(formatSafeDocumentRow);

  return { found: true, student: stuRes.data, documents: safeDocs, applications: appsRes.data ?? [], tasks: tasksRes.data ?? [] };
}

export async function getStudentNotesTool(ctx: AssistantToolContext, input: z.infer<typeof studentIdInput>) {
  const { data, error } = await ctx.supabase
    .from("student_notes")
    .select("items, last_built_at")
    .eq("student_id", input.studentId)
    .maybeSingle();
  if (error) return { error: `get_student_notes failed: ${error.message}` };
  return {
    lastBuiltAt: data?.last_built_at ?? null,
    items: parseStudentNoteItems(data?.items).slice(0, 30).map((it) => ({
      id: it.id,
      kind: it.kind,
      text: it.text,
      dueDate: it.due_date,
      sourceEmailIds: it.source_email_ids,
      editedByHuman: it.edited_by_human,
    })),
  };
}

export async function listApplicationsTool(ctx: AssistantToolContext, input: z.infer<typeof studentIdInput>) {
  const { data, error } = await ctx.supabase
    .from("applications")
    .select("id, status, applied_on, platform:universities!applications_platform_id_fkey(id, name), universities!applications_university_id_fkey(id, name), university_programs(id, name)")
    .eq("student_id", input.studentId)
    .order("applied_on", { ascending: false })
    .limit(30);
  if (error) return { error: `list_applications failed: ${error.message}` };
  return { items: data ?? [] };
}
