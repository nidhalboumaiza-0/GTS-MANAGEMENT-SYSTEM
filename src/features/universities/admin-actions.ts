"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireAdmin } from "@/lib/auth";
import {
  DEFAULT_SOURCE_NAME,
  runUniversityImport,
  type UniversityImportSummary,
} from "./importer";
import {
  handleReportSchema,
  mergeUniversitiesSchema,
  setUniversityActiveSchema,
  studyFieldSchema,
  type UniversityActionErrorKey,
} from "./schemas";

function revalidateAdminCatalogPaths(universityId?: string) {
  for (const loc of routing.locales) {
    revalidatePath(`/${loc}/universities`);
    revalidatePath(`/${loc}/universities/reports`);
    revalidatePath(`/${loc}/universities/import`);
    revalidatePath(`/${loc}/config/study-fields`);
    revalidatePath(`/${loc}/students/new`);
    if (universityId) revalidatePath(`/${loc}/universities/${universityId}`);
  }
}

export async function setUniversityActiveAction(input: {
  universityId: string;
  isActive: boolean;
  locale: AppLocale;
}): Promise<{ ok?: boolean; errorKey?: UniversityActionErrorKey }> {
  const parsed = setUniversityActiveSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireAdmin({ mode: "action", locale: parsed.data.locale });
  const { error } = await session.supabase
    .from("universities")
    .update({ is_active: parsed.data.isActive })
    .eq("id", parsed.data.universityId);
  if (error) return { errorKey: "actionFailed" };
  revalidateAdminCatalogPaths(parsed.data.universityId);
  return { ok: true };
}

export async function mergeUniversitiesAction(input: {
  sourceId: string;
  targetId: string;
  locale: AppLocale;
}): Promise<{ ok?: boolean; errorKey?: UniversityActionErrorKey }> {
  const parsed = mergeUniversitiesSchema.safeParse(input);
  if (!parsed.success) {
    const isSame = parsed.error.issues.some((i) => i.message === "sameTarget");
    return { errorKey: isSame ? "sameTarget" : "invalidInput" };
  }

  const session = await requireAdmin({ mode: "action", locale: parsed.data.locale });
  const { error } = await session.supabase.rpc("merge_universities", {
    p_source_id: parsed.data.sourceId,
    p_target_id: parsed.data.targetId,
  });
  if (error) return { errorKey: "actionFailed" };
  revalidateAdminCatalogPaths(parsed.data.targetId);
  return { ok: true };
}

export async function handleUniversityReportAction(input: {
  reportId: string;
  status: "fixed" | "dismissed";
  locale: AppLocale;
}): Promise<{ ok?: boolean; errorKey?: UniversityActionErrorKey }> {
  const parsed = handleReportSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireAdmin({ mode: "action", locale: parsed.data.locale });
  const { data: updated, error } = await session.supabase
    .from("university_reports")
    .update({
      status: parsed.data.status,
      handled_by: session.user.id,
      handled_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.reportId)
    .select("university_id")
    .single();
  if (error) return { errorKey: "actionFailed" };
  revalidateAdminCatalogPaths(updated?.university_id);
  return { ok: true };
}

export async function saveStudyFieldAction(input: unknown): Promise<{
  ok?: boolean;
  errorKey?: UniversityActionErrorKey;
}> {
  const parsed = studyFieldSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireAdmin({ mode: "action", locale: parsed.data.locale });
  const payload = {
    code: parsed.data.code.trim().toLowerCase(),
    name_fr: parsed.data.nameFr.trim(),
    name_en: parsed.data.nameEn.trim(),
    name_ar: parsed.data.nameAr.trim(),
    sort_order: parsed.data.sortOrder,
  };
  const res = parsed.data.id
    ? await session.supabase.from("study_fields").update(payload).eq("id", parsed.data.id)
    : await session.supabase.from("study_fields").insert({ ...payload, is_active: true });

  if (res.error) {
    return { errorKey: res.error.code === "23505" ? "duplicateCode" : "actionFailed" };
  }
  revalidateAdminCatalogPaths();
  return { ok: true };
}

export async function setStudyFieldActiveAction(input: {
  id: string;
  isActive: boolean;
  locale: AppLocale;
}): Promise<{ ok?: boolean; errorKey?: UniversityActionErrorKey }> {
  const schema = z.object({ id: z.string().uuid(), isActive: z.boolean(), locale: z.enum(routing.locales) });
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireAdmin({ mode: "action", locale: parsed.data.locale });
  const { error } = await session.supabase.from("study_fields").update({ is_active: parsed.data.isActive }).eq("id", parsed.data.id);
  if (error) return { errorKey: "actionFailed" };
  revalidateAdminCatalogPaths();
  return { ok: true };
}

const importRequestSchema = z.object({
  jsonText: z.string().min(2),
  sourceName: z.string().trim().max(160).optional(),
  dryRun: z.boolean().default(true),
  locale: z.enum(routing.locales),
});

export async function runUniversityImportAction(input: {
  jsonText: string;
  sourceName?: string;
  dryRun: boolean;
  locale: AppLocale;
}): Promise<{ ok?: boolean; summary?: UniversityImportSummary; errorKey?: UniversityActionErrorKey }> {
  const parsed = importRequestSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireAdmin({ mode: "action", locale: parsed.data.locale });
  let rawJson: unknown;
  try {
    rawJson = JSON.parse(parsed.data.jsonText);
  } catch {
    return { errorKey: "invalidJson" };
  }

  const summary = await runUniversityImport({
    supabase: session.supabase,
    rawJson,
    sourceName: parsed.data.sourceName || DEFAULT_SOURCE_NAME,
    dryRun: parsed.data.dryRun,
  });

  if (!parsed.data.dryRun) {
    await session.supabase.rpc("log_activity", {
      p_action: "university_import",
      p_entity: "universities",
      p_details: {
        source: parsed.data.sourceName || DEFAULT_SOURCE_NAME,
        created: summary.created,
        updated: summary.updated,
        unchanged: summary.unchanged,
        problems: summary.problems.length,
      },
    });
    revalidateAdminCatalogPaths();
  }
  return { ok: true, summary };
}
