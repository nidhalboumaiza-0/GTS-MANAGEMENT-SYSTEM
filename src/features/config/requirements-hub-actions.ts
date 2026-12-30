"use server";

import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { revalidateConfigRoutes, type ConfigActionResult } from "./action-helpers";
import type { OpenFilesImpactSummary } from "./requirements-hub-types";

const localeSchema = z.enum(["fr", "en", "ar"]);
const uuidSchema = z.string().uuid();

const baseItemsSchema = z.object({
  items: z.array(
    z.object({
      documentTypeId: uuidSchema,
      levelId: uuidSchema.nullable(),
      needsTranslation: z.boolean(),
      note: z.string().trim().max(500).nullable().optional(),
      sortOrder: z.number().int().min(0).max(9999),
    }),
  ),
  locale: localeSchema,
});

const cellItemsSchema = z.object({
  countryId: uuidSchema,
  levelId: uuidSchema,
  items: z.array(
    z.object({
      documentTypeId: uuidSchema,
      needsTranslation: z.boolean(),
      note: z.string().trim().max(500).nullable().optional(),
      sortOrder: z.number().int().min(0).max(9999),
    }),
  ),
  locale: localeSchema,
});

const visaListSchema = z.object({
  visaTypeId: uuidSchema,
  items: z.array(
    z.object({
      documentTypeId: uuidSchema,
      needsTranslation: z.boolean(),
      legalisationOrApostille: z.boolean().nullable().optional(),
      appliesTo: z.string().trim().max(40).default("all"),
      appliesToLevels: z.array(z.string().trim().min(1)).nullable().optional(),
      sourceLabel: z.string().trim().max(300).nullable().optional(),
      notes: z.string().trim().max(500).nullable().optional(),
      sortOrder: z.number().int().min(0).max(9999),
    }),
  ),
  locale: localeSchema,
});

const visaFactsSchema = z.object({
  visaTypeId: uuidSchema,
  visaFee: z.string().trim().max(1000).nullable(),
  otherFees: z.string().trim().max(1000).nullable(),
  processingTime: z.string().trim().max(1000).nullable(),
  financialRequirement: z.string().trim().max(2000).nullable(),
  whereToApply: z.string().trim().max(1000).nullable(),
  howToApply: z.string().trim().max(3000).nullable(),
  afterArrival: z.string().trim().max(2000).nullable(),
  notes: z.string().trim().max(3000).nullable(),
  source: z.string().trim().max(300).nullable(),
  sourceUrls: z.array(z.string().trim().max(500)),
  locale: localeSchema,
});

const scholarshipListSchema = z.object({
  scholarshipId: uuidSchema,
  items: z.array(
    z.object({
      documentTypeId: uuidSchema,
      needsTranslation: z.boolean(),
      legalisationOrApostille: z.boolean().nullable().optional(),
      notes: z.string().trim().max(500).nullable().optional(),
      sortOrder: z.number().int().min(0).max(9999),
    }),
  ),
  locale: localeSchema,
});

const verifySchema = z.object({
  listKind: z.enum(["base", "country_level", "visa", "scholarship"]),
  countryId: uuidSchema.nullable().optional(),
  levelId: uuidSchema.nullable().optional(),
  visaTypeId: uuidSchema.nullable().optional(),
  scholarshipId: uuidSchema.nullable().optional(),
  verified: z.boolean(),
  locale: localeSchema,
});

export async function saveBaseRequirementsAction(input: z.infer<typeof baseItemsSchema>): Promise<ConfigActionResult> {
  const parsed = baseItemsSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireAdmin({ locale: parsed.data.locale, mode: "action" });
  const { data, error } = await session.supabase.rpc("save_base_requirements", {
    p_items: parsed.data.items.map((i) => ({
      document_type_id: i.documentTypeId, level_id: i.levelId, needs_translation: i.needsTranslation,
      note: i.note ?? null, sort_order: i.sortOrder,
    })),
  });
  if (error) return { errorKey: "actionFailed" };
  revalidateConfigRoutes();
  const payload = (data ?? {}) as Record<string, unknown>;
  return { ok: true, affectedOpenStudents: Number(payload.affected_open_students ?? 0) };
}

export async function saveCountryLevelCellAction(input: z.infer<typeof cellItemsSchema>): Promise<ConfigActionResult> {
  const parsed = cellItemsSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireAdmin({ locale: parsed.data.locale, mode: "action" });
  const { data, error } = await session.supabase.rpc("save_country_level_requirements", {
    p_country_id: parsed.data.countryId,
    p_level_id: parsed.data.levelId,
    p_items: parsed.data.items.map((i) => ({
      document_type_id: i.documentTypeId, needs_translation: i.needsTranslation,
      note: i.note ?? null, sort_order: i.sortOrder,
    })),
  });
  if (error) return { errorKey: "actionFailed" };
  revalidateConfigRoutes();
  const payload = (data ?? {}) as Record<string, unknown>;
  return { ok: true, affectedOpenStudents: Number(payload.affected_open_students ?? 0) };
}

export async function saveVisaListAction(input: z.infer<typeof visaListSchema>): Promise<ConfigActionResult> {
  const parsed = visaListSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireAdmin({ locale: parsed.data.locale, mode: "action" });
  const { error } = await session.supabase.rpc("save_visa_requirements_list", {
    p_visa_type_id: parsed.data.visaTypeId,
    p_items: parsed.data.items.map((i) => ({
      document_type_id: i.documentTypeId, needs_translation: i.needsTranslation,
      legalisation_or_apostille: i.legalisationOrApostille ?? null, applies_to: i.appliesTo,
      applies_to_levels: i.appliesToLevels ?? null, source_label: i.sourceLabel ?? null,
      notes: i.notes ?? null, sort_order: i.sortOrder,
    })),
  });
  if (error) return { errorKey: "actionFailed" };
  revalidateConfigRoutes();
  return { ok: true };
}

export async function saveVisaGuideFactsAction(input: z.infer<typeof visaFactsSchema>): Promise<ConfigActionResult> {
  const parsed = visaFactsSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireAdmin({ locale: parsed.data.locale, mode: "action" });
  const d = parsed.data;
  const { error } = await session.supabase.from("visa_types").update({
    visa_fee: d.visaFee, other_fees: d.otherFees, processing_time: d.processingTime,
    financial_requirement: d.financialRequirement, where_to_apply: d.whereToApply,
    how_to_apply: d.howToApply, after_arrival: d.afterArrival, notes: d.notes,
    source: d.source, source_urls: d.sourceUrls.filter(Boolean),
  }).eq("id", d.visaTypeId);
  if (error) return { errorKey: "actionFailed" };
  await session.supabase.rpc("mark_requirement_list_verified", {
    p_list_kind: "visa", p_visa_type_id: d.visaTypeId, p_verified: false,
  });
  revalidateConfigRoutes();
  return { ok: true };
}

export async function splitVisaSharedListAction(input: { visaTypeId: string; locale: "fr" | "en" | "ar" }): Promise<ConfigActionResult> {
  if (!uuidSchema.safeParse(input.visaTypeId).success) return { errorKey: "invalidInput" };
  const session = await requireAdmin({ locale: input.locale, mode: "action" });
  const { error } = await session.supabase.rpc("split_visa_shared_document_list", { p_visa_type_id: input.visaTypeId });
  if (error) return { errorKey: "actionFailed" };
  revalidateConfigRoutes();
  return { ok: true };
}

export async function syncVisaOpenFilesAction(input: { visaTypeId: string; dryRun: boolean; locale: "fr" | "en" | "ar" }): Promise<ConfigActionResult & { impact?: OpenFilesImpactSummary }> {
  if (!uuidSchema.safeParse(input.visaTypeId).success) return { errorKey: "invalidInput" };
  const session = await requireAdmin({ locale: input.locale, mode: "action" });
  const { data, error } = await session.supabase.rpc("apply_visa_requirements_to_open_files", {
    p_visa_type_id: input.visaTypeId, p_dry_run: input.dryRun,
  });
  if (error) return { errorKey: "actionFailed" };
  if (!input.dryRun) revalidateConfigRoutes();
  const p = (data ?? {}) as Record<string, unknown>;
  return { ok: true, impact: { affectedOpenFiles: Number(p.affected_open_files ?? 0), added: Number(p.added ?? 0), removed: Number(p.removed ?? 0), keptOptional: Number(p.kept_optional ?? 0) } };
}

export async function saveScholarshipListAction(input: z.infer<typeof scholarshipListSchema>): Promise<ConfigActionResult> {
  const parsed = scholarshipListSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireAdmin({ locale: parsed.data.locale, mode: "action" });
  const { error } = await session.supabase.rpc("save_scholarship_requirements_list", {
    p_scholarship_id: parsed.data.scholarshipId,
    p_items: parsed.data.items.map((i) => ({
      document_type_id: i.documentTypeId, needs_translation: i.needsTranslation,
      legalisation_or_apostille: i.legalisationOrApostille ?? null, notes: i.notes ?? null, sort_order: i.sortOrder,
    })),
  });
  if (error) return { errorKey: "actionFailed" };
  revalidateConfigRoutes();
  return { ok: true };
}

export async function syncScholarshipOpenFilesAction(input: { scholarshipId: string; dryRun: boolean; locale: "fr" | "en" | "ar" }): Promise<ConfigActionResult & { impact?: OpenFilesImpactSummary }> {
  if (!uuidSchema.safeParse(input.scholarshipId).success) return { errorKey: "invalidInput" };
  const session = await requireAdmin({ locale: input.locale, mode: "action" });
  const { data, error } = await session.supabase.rpc("apply_scholarship_requirements_to_open_files", {
    p_scholarship_id: input.scholarshipId, p_dry_run: input.dryRun,
  });
  if (error) return { errorKey: "actionFailed" };
  if (!input.dryRun) revalidateConfigRoutes();
  const p = (data ?? {}) as Record<string, unknown>;
  return { ok: true, impact: { affectedOpenFiles: Number(p.affected_open_files ?? 0), added: Number(p.added ?? 0), removed: Number(p.removed ?? 0), keptOptional: Number(p.kept_optional ?? 0) } };
}

export async function markListVerifiedAction(input: z.infer<typeof verifySchema>): Promise<ConfigActionResult> {
  const parsed = verifySchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireAdmin({ locale: parsed.data.locale, mode: "action" });
  const d = parsed.data;
  const { error } = await session.supabase.rpc("mark_requirement_list_verified", {
    p_list_kind: d.listKind, p_country_id: d.countryId ?? undefined, p_level_id: d.levelId ?? undefined,
    p_visa_type_id: d.visaTypeId ?? undefined, p_scholarship_id: d.scholarshipId ?? undefined, p_verified: d.verified,
  });
  if (error) return { errorKey: "actionFailed" };
  revalidateConfigRoutes();
  return { ok: true };
}

export async function safeDeleteDocumentTypeAction(input: { documentTypeId: string; locale: "fr" | "en" | "ar" }): Promise<ConfigActionResult> {
  if (!uuidSchema.safeParse(input.documentTypeId).success) return { errorKey: "invalidInput" };
  const session = await requireAdmin({ locale: input.locale, mode: "action" });
  const { error } = await session.supabase.rpc("safe_delete_document_type", { p_document_type_id: input.documentTypeId });
  if (error) return { errorKey: "actionFailed" };
  revalidateConfigRoutes();
  return { ok: true };
}
