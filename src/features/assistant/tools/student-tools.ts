import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { parseStudentNoteItems } from "../notes-builder";

export interface AssistantToolContext {
  supabase: SupabaseClient<Database>;
}

export const findStudentInput = z.object({ query: z.string().trim().min(1).max(120) });

export async function findStudentTool(ctx: AssistantToolContext, input: z.infer<typeof findStudentInput>) {
  const { data, error } = await ctx.supabase.rpc("search_students", { p_tab: "all", p_q: input.query, p_page: 1, p_page_size: 10 });
  if (error) return { error: `search_students failed: ${error.message}` };
  const items = ((data as { items?: Array<Record<string, unknown>> } | null)?.items) ?? [];
  return {
    ambiguous: items.length > 1,
    candidates: items.map((s) => ({
      id: String(s.id ?? ""), firstName: String(s.first_name ?? ""), lastName: String(s.last_name ?? ""),
      nameAr: typeof s.name_ar === "string" ? s.name_ar : null, status: String(s.status ?? ""),
      countryCode: typeof s.country_code === "string" ? s.country_code : null, levelCode: typeof s.level_code === "string" ? s.level_code : null,
    })),
  };
}

export const studentIdInput = z.object({ studentId: z.string().uuid() });

interface RawDocRow {
  status: string;
  year_label: string | null;
  is_required: boolean;
  needs_translation: boolean;
  origin: string;
  excluded_at: string | null;
  excluded_reason: string | null;
  student_files: unknown;
  document_types: unknown;
}

function formatSafeDocumentRow(d: RawDocRow) {
  const dt = d.document_types as { code?: string; name_fr?: string } | null;
  const sf = d.student_files as { kind?: string } | null;
  const excluded = Boolean(d.excluded_at);
  return {
    code: dt?.code ?? "",
    label: dt?.name_fr ?? "",
    fileKind: sf?.kind ?? "application",
    origin: d.origin,
    isRequired: d.is_required,
    noLongerRequired: !excluded && !d.is_required && d.origin !== "manual",
    needsTranslation: d.needs_translation,
    excluded,
    excludedReason: d.excluded_reason ?? null,
    status: excluded ? "not_asked" : d.status,
    yearLabel: d.year_label,
  };
}

async function fetchVerificationSummary(
  supabase: SupabaseClient<Database>,
  student: { country_id: string; level_id: string; study_path?: string | null },
  studentId: string,
) {
  const rpc = supabase.rpc.bind(supabase) as unknown as (fn: string, args: Record<string, unknown>) => Promise<{ data: Array<{ origin: string }> | null }>;
  const [effRes, rlvBaseRes, rlvCountryRes, visaFilesRes] = await Promise.all([
    rpc("effective_requirements", {
      p_country_id: student.country_id,
      p_level_id: student.level_id,
      p_study_path: student.study_path ?? "university",
    }),
    supabase.from("requirement_list_verifications").select("verified_at").eq("list_kind", "base").maybeSingle(),
    supabase.from("requirement_list_verifications").select("verified_at").eq("list_kind", "country_level").eq("country_id", student.country_id).eq("level_id", student.level_id).maybeSingle(),
    supabase.from("student_files").select("visa_type_id, scholarship_id").eq("student_id", studentId).in("kind", ["visa", "scholarship"]),
  ]);
  const visaIds = (visaFilesRes.data ?? []).map((f) => f.visa_type_id).filter((id): id is string => Boolean(id));
  const visaRlvRes = visaIds.length > 0
    ? await supabase.from("requirement_list_verifications").select("visa_type_id, verified_at").eq("list_kind", "visa").in("visa_type_id", visaIds)
    : { data: [] };

  const effRows = effRes.data ?? [];
  const countryLevelCount = effRows.filter((r) => r.origin === "country_level").length;
  const baseVerified = Boolean(rlvBaseRes.data?.verified_at);
  const countryLevelVerified = Boolean(rlvCountryRes.data?.verified_at);
  const unverifiedLists: string[] = [];
  if (!baseVerified) unverifiedLists.push("base");
  if (!countryLevelVerified) unverifiedLists.push("country_level");
  const verifiedVisaIds = new Set((visaRlvRes.data ?? []).filter((r) => Boolean(r.verified_at)).map((r) => r.visa_type_id));
  if (visaIds.some((id) => !verifiedVisaIds.has(id))) unverifiedLists.push("visa");

  return {
    baseVerified,
    countryLevelVerified,
    countryLevelEmpty: countryLevelCount === 0,
    effectiveRequirementsCount: effRows.length,
    unverifiedLists,
    disclaimer: unverifiedLists.length > 0 ? "Pas encore vérifié — ne pas présenter ces listes comme une règle officielle." : null,
  };
}

function summarizeSafeDocs(docs: ReturnType<typeof formatSafeDocumentRow>[]) {
  return {
    missingRequired: docs.filter((d) => !d.excluded && d.isRequired && d.status === "missing").length,
    rejectedRequired: docs.filter((d) => !d.excluded && d.isRequired && d.status === "rejected").length,
    toTranslateRequired: docs.filter((d) => !d.excluded && d.isRequired && d.status === "to_translate").length,
    optionalOrNoLongerAsked: docs.filter((d) => !d.excluded && !d.isRequired).length,
    excludedCount: docs.filter((d) => d.excluded).length,
  };
}

export async function getStudentFileTool(ctx: AssistantToolContext, input: z.infer<typeof studentIdInput>) {
  const [stuRes, docsRes, appsRes, tasksRes] = await Promise.all([
    ctx.supabase.from("students").select("id, first_name, last_name, name_ar, status, registered_on, passport_expiry, country_id, level_id, study_path, countries(code, name_fr), levels(code, name_fr), study_fields(code, name_fr)" as "id").eq("id", input.studentId).maybeSingle(),
    ctx.supabase.from("student_documents").select("status, year_label, is_required, needs_translation, origin, excluded_at, excluded_reason, student_files(kind), document_types!inner(code, name_fr, is_sensitive)").eq("student_id", input.studentId),
    ctx.supabase.from("applications").select("id, status, applied_on, universities!applications_university_id_fkey(name, kind), university_programs(name)").eq("student_id", input.studentId).limit(25),
    ctx.supabase.from("student_tasks").select("id, title, task_type, due_date, done_at").eq("student_id", input.studentId).order("due_date", { ascending: true, nullsFirst: false }).limit(20),
  ]);
  const firstErr = stuRes.error ?? docsRes.error ?? appsRes.error ?? tasksRes.error;
  if (firstErr) return { error: `get_student_file failed: ${firstErr.message}` };
  if (!stuRes.data) return { found: false };

  // Never include sensitive documents (Rule 22), passport_number, photo_path, fee receipts, or credentials
  const safeDocs = (docsRes.data ?? [])
    .filter((d) => !(d.document_types as { is_sensitive?: boolean } | null)?.is_sensitive)
    .map(formatSafeDocumentRow);
  const studentData = stuRes.data as unknown as { country_id: string; level_id: string; study_path?: string | null };
  const verification = await fetchVerificationSummary(ctx.supabase, { country_id: studentData.country_id, level_id: studentData.level_id, study_path: studentData.study_path }, input.studentId);

  return {
    found: true,
    student: stuRes.data,
    documents: safeDocs,
    documentSummary: summarizeSafeDocs(safeDocs),
    verification,
    applications: (appsRes.data ?? []).map((a) => {
      const uni = a.universities as { name?: string; kind?: string } | null;
      return {
        ...a,
        institutionKind: uni?.kind === "training_center" ? "training_center" : "university",
      };
    }),
    tasks: tasksRes.data ?? [],
  };
}

export async function getStudentNotesTool(ctx: AssistantToolContext, input: z.infer<typeof studentIdInput>) {
  const { data, error } = await ctx.supabase.from("student_notes").select("items, last_built_at").eq("student_id", input.studentId).maybeSingle();
  if (error) return { error: `get_student_notes failed: ${error.message}` };
  return {
    lastBuiltAt: data?.last_built_at ?? null,
    items: parseStudentNoteItems(data?.items).slice(0, 30).map((it) => ({ id: it.id, kind: it.kind, text: it.text, dueDate: it.due_date, sourceEmailIds: it.source_email_ids, editedByHuman: it.edited_by_human })),
  };
}

export async function listApplicationsTool(ctx: AssistantToolContext, input: z.infer<typeof studentIdInput>) {
  const { data, error } = await ctx.supabase.from("applications").select("id, status, applied_on, platform:universities!applications_platform_id_fkey(id, name), universities!applications_university_id_fkey(id, name, kind), university_programs(id, name)").eq("student_id", input.studentId).order("applied_on", { ascending: false }).limit(30);
  if (error) return { error: `list_applications failed: ${error.message}` };
  return {
    items: (data ?? []).map((a) => {
      const uni = a.universities as { id?: string; name?: string; kind?: string } | null;
      return {
        ...a,
        institutionKind: uni?.kind === "training_center" ? "training_center" : "university",
      };
    }),
  };
}
