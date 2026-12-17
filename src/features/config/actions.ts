"use server";

import { requireAdmin } from "@/lib/auth";
import {
  reorderOrderedEntity,
  revalidateConfigRoutes,
  toggleOrderedEntityActive,
  upsertCatalogItem,
  type ConfigActionResult,
} from "./action-helpers";
import {
  addCountrySchema,
  createCatalogItemSchema,
  reorderConfigSchema,
  toggleConfigActiveSchema,
  updateCatalogItemSchema,
  updateCountrySchema,
  type AddCountryInput,
  type CreateCatalogItemInput,
  type ReorderConfigInput,
  type ToggleConfigActiveInput,
  type UpdateCatalogItemInput,
  type UpdateCountryInput,
} from "./schemas";

export async function addCountryAction(
  input: AddCountryInput,
): Promise<ConfigActionResult> {
  const parsed = addCountrySchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const { code, nameFr, nameEn, nameAr, sortOrder, locale } = parsed.data;
  const session = await requireAdmin({ locale, mode: "action" });
  const { error } = await session.supabase.from("countries").insert({
    code,
    name_fr: nameFr,
    name_en: nameEn,
    name_ar: nameAr,
    sort_order: sortOrder,
    is_active: true,
  });
  if (error) return { errorKey: error.code === "23505" ? "alreadyExists" : "actionFailed" };
  revalidateConfigRoutes();
  return { ok: true };
}

export async function updateCountryAction(
  input: UpdateCountryInput,
): Promise<ConfigActionResult> {
  const parsed = updateCountrySchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const { id, nameFr, nameEn, nameAr, sortOrder, locale } = parsed.data;
  const session = await requireAdmin({ locale, mode: "action" });
  const { error } = await session.supabase
    .from("countries")
    .update({ name_fr: nameFr, name_en: nameEn, name_ar: nameAr, sort_order: sortOrder, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return { errorKey: "actionFailed" };
  revalidateConfigRoutes();
  return { ok: true };
}

export async function toggleCountryActiveAction(input: ToggleConfigActiveInput): Promise<ConfigActionResult> {
  const parsed = toggleConfigActiveSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireAdmin({ locale: parsed.data.locale, mode: "action" });
  return toggleOrderedEntityActive({ supabase: session.supabase, table: "countries", id: parsed.data.id, isActive: parsed.data.isActive });
}

export async function reorderCountryAction(input: ReorderConfigInput): Promise<ConfigActionResult> {
  const parsed = reorderConfigSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireAdmin({ locale: parsed.data.locale, mode: "action" });
  return reorderOrderedEntity({ supabase: session.supabase, table: "countries", id: parsed.data.id, direction: parsed.data.direction });
}

export async function createLevelAction(input: CreateCatalogItemInput): Promise<ConfigActionResult> {
  const parsed = createCatalogItemSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireAdmin({ locale: parsed.data.locale, mode: "action" });
  return upsertCatalogItem({ supabase: session.supabase, table: "levels", ...parsed.data });
}

export async function updateLevelAction(input: UpdateCatalogItemInput): Promise<ConfigActionResult> {
  const parsed = updateCatalogItemSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireAdmin({ locale: parsed.data.locale, mode: "action" });
  return upsertCatalogItem({ supabase: session.supabase, table: "levels", ...parsed.data });
}

export async function toggleLevelActiveAction(input: ToggleConfigActiveInput): Promise<ConfigActionResult> {
  const parsed = toggleConfigActiveSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireAdmin({ locale: parsed.data.locale, mode: "action" });
  return toggleOrderedEntityActive({ supabase: session.supabase, table: "levels", id: parsed.data.id, isActive: parsed.data.isActive });
}

export async function reorderLevelAction(input: ReorderConfigInput): Promise<ConfigActionResult> {
  const parsed = reorderConfigSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireAdmin({ locale: parsed.data.locale, mode: "action" });
  return reorderOrderedEntity({ supabase: session.supabase, table: "levels", id: parsed.data.id, direction: parsed.data.direction });
}

export async function createDocumentTypeAction(input: CreateCatalogItemInput): Promise<ConfigActionResult> {
  const parsed = createCatalogItemSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireAdmin({ locale: parsed.data.locale, mode: "action" });
  return upsertCatalogItem({ supabase: session.supabase, table: "document_types", ...parsed.data });
}

export async function updateDocumentTypeAction(input: UpdateCatalogItemInput): Promise<ConfigActionResult> {
  const parsed = updateCatalogItemSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireAdmin({ locale: parsed.data.locale, mode: "action" });
  return upsertCatalogItem({ supabase: session.supabase, table: "document_types", ...parsed.data });
}

export async function toggleDocumentTypeActiveAction(input: ToggleConfigActiveInput): Promise<ConfigActionResult> {
  const parsed = toggleConfigActiveSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireAdmin({ locale: parsed.data.locale, mode: "action" });
  return toggleOrderedEntityActive({ supabase: session.supabase, table: "document_types", id: parsed.data.id, isActive: parsed.data.isActive });
}

export async function reorderDocumentTypeAction(input: ReorderConfigInput): Promise<ConfigActionResult> {
  const parsed = reorderConfigSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireAdmin({ locale: parsed.data.locale, mode: "action" });
  return reorderOrderedEntity({ supabase: session.supabase, table: "document_types", id: parsed.data.id, direction: parsed.data.direction });
}
