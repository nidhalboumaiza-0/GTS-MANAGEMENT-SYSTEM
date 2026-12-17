import "server-only";
import { revalidatePath } from "next/cache";
import { routing } from "@/i18n/routing";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

export type ConfigActionErrorKey =
  | "invalidInput"
  | "alreadyExists"
  | "notFound"
  | "noTargetSelected"
  | "invalidTarget"
  | "actionFailed";

export interface ConfigActionResult {
  ok?: boolean;
  errorKey?: ConfigActionErrorKey;
  affectedOpenStudents?: number;
  summary?: {
    targetsCount: number;
    added: number;
    updated: number;
    removed: number;
    affectedOpenStudents: number;
  };
}

export type OrderedConfigTable = "countries" | "levels" | "document_types";
export type CatalogConfigTable = "levels" | "document_types";

export function revalidateConfigRoutes() {
  for (const loc of routing.locales) {
    revalidatePath(`/${loc}/config`);
    revalidatePath(`/${loc}/config/countries`);
    revalidatePath(`/${loc}/config/levels`);
    revalidatePath(`/${loc}/config/document-types`);
    revalidatePath(`/${loc}/config/requirements`);
    revalidatePath(`/${loc}/config/settings`);
    revalidatePath(`/${loc}/staff`);
  }
}

export function slugifyConfigCode(nameEn: string): string {
  const normalized = nameEn
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return normalized.length >= 2 ? normalized.slice(0, 48) : "item";
}

export async function resolveUniqueCatalogCode(
  supabase: SupabaseClient<Database>,
  table: CatalogConfigTable,
  baseNameEn: string,
): Promise<string> {
  const base = slugifyConfigCode(baseNameEn);
  const { data } = await supabase
    .from(table)
    .select("code")
    .like("code", `${base}%`);

  const taken = new Set((data ?? []).map((r) => r.code));
  if (!taken.has(base)) return base;

  let suffix = 2;
  while (taken.has(`${base}_${suffix}`)) {
    suffix += 1;
  }
  return `${base}_${suffix}`;
}

export async function toggleOrderedEntityActive(params: {
  supabase: SupabaseClient<Database>;
  table: OrderedConfigTable;
  id: string;
  isActive: boolean;
}): Promise<ConfigActionResult> {
  const { error } = await params.supabase
    .from(params.table)
    .update({ is_active: params.isActive, updated_at: new Date().toISOString() })
    .eq("id", params.id);

  if (error) return { errorKey: "actionFailed" };
  revalidateConfigRoutes();
  return { ok: true };
}

export async function reorderOrderedEntity(params: {
  supabase: SupabaseClient<Database>;
  table: OrderedConfigTable;
  id: string;
  direction: "up" | "down";
}): Promise<ConfigActionResult> {
  const { data: rows, error } = await params.supabase
    .from(params.table)
    .select("id, sort_order")
    .order("sort_order", { ascending: true })
    .order("name_en", { ascending: true });

  if (error || !rows) return { errorKey: "actionFailed" };

  const index = rows.findIndex((r) => r.id === params.id);
  if (index === -1) return { errorKey: "notFound" };

  const swapIndex = params.direction === "up" ? index - 1 : index + 1;
  if (swapIndex < 0 || swapIndex >= rows.length) return { ok: true };

  const current = rows[index];
  const neighbor = rows[swapIndex];
  const newCurrentOrder = neighbor.sort_order === current.sort_order
    ? (params.direction === "up" ? current.sort_order - 1 : current.sort_order + 1)
    : neighbor.sort_order;
  const newNeighborOrder = neighbor.sort_order === current.sort_order
    ? current.sort_order
    : current.sort_order;

  const now = new Date().toISOString();
  const [resA, resB] = await Promise.all([
    params.supabase
      .from(params.table)
      .update({ sort_order: newCurrentOrder, updated_at: now })
      .eq("id", current.id),
    params.supabase
      .from(params.table)
      .update({ sort_order: newNeighborOrder, updated_at: now })
      .eq("id", neighbor.id),
  ]);

  if (resA.error || resB.error) return { errorKey: "actionFailed" };
  revalidateConfigRoutes();
  return { ok: true };
}

export async function upsertCatalogItem(params: {
  supabase: SupabaseClient<Database>;
  table: CatalogConfigTable;
  nameFr: string;
  nameEn: string;
  nameAr: string;
  sortOrder: number;
  id?: string;
}): Promise<ConfigActionResult> {
  const now = new Date().toISOString();
  if (params.id) {
    const { error } = await params.supabase
      .from(params.table)
      .update({
        name_fr: params.nameFr,
        name_en: params.nameEn,
        name_ar: params.nameAr,
        sort_order: params.sortOrder,
        updated_at: now,
      })
      .eq("id", params.id);
    if (error) return { errorKey: "actionFailed" };
  } else {
    const code = await resolveUniqueCatalogCode(
      params.supabase,
      params.table,
      params.nameEn,
    );
    const { error } = await params.supabase.from(params.table).insert({
      code,
      name_fr: params.nameFr,
      name_en: params.nameEn,
      name_ar: params.nameAr,
      sort_order: params.sortOrder,
      is_active: true,
    });
    if (error) {
      if (error.code === "23505") return { errorKey: "alreadyExists" };
      return { errorKey: "actionFailed" };
    }
  }

  revalidateConfigRoutes();
  return { ok: true };
}
