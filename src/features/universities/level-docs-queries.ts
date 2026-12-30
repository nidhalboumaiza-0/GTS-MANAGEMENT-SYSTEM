import "server-only";
import type { AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth";

export interface UniversityLevelDocRow {
  id: string;
  levelId: string | null;
  documentTypeId: string;
  documentName: string;
  needsTranslation: boolean;
  note: string | null;
  sortOrder: number;
  verifiedAt: string | null;
  verifiedByName: string | null;
}

export interface UniversityDocTypeChoice {
  id: string;
  code: string;
  name: string;
}

export async function getUniversityLevelDocsBundle(
  locale: AppLocale,
  universityId: string,
): Promise<{
  rows: UniversityLevelDocRow[];
  documentTypes: UniversityDocTypeChoice[];
}> {
  const session = await requireUser({ locale });
  const col = locale === "fr" ? "name_fr" : locale === "ar" ? "name_ar" : "name_en";
  const [rowsRes, dtRes, profRes] = await Promise.all([
    session.supabase
      .from("university_document_types")
      .select("id, level_id, document_type_id, needs_translation, note, sort_order, verified_at, verified_by")
      .eq("university_id", universityId)
      .order("sort_order", { ascending: true }),
    session.supabase
      .from("document_types")
      .select("id, code, name_fr, name_en, name_ar, sort_order")
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    session.supabase.from("profiles").select("id, full_name"),
  ]);

  const dtMap = new Map((dtRes.data ?? []).map((d) => [d.id, d[col]]));
  const profMap = new Map((profRes.data ?? []).map((p) => [p.id, p.full_name]));

  return {
    rows: (rowsRes.data ?? []).map((r) => ({
      id: r.id,
      levelId: r.level_id,
      documentTypeId: r.document_type_id,
      documentName: dtMap.get(r.document_type_id) ?? r.document_type_id,
      needsTranslation: r.needs_translation,
      note: r.note,
      sortOrder: r.sort_order,
      verifiedAt: r.verified_at,
      verifiedByName: r.verified_by ? (profMap.get(r.verified_by) ?? null) : null,
    })),
    documentTypes: (dtRes.data ?? []).map((d) => ({ id: d.id, code: d.code, name: d[col] })),
  };
}
