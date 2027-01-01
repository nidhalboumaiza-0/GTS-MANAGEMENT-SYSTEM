import type { SupabaseClient } from "@supabase/supabase-js";
import { TRAINING_CENTER_KIND } from "@/features/universities";
import type { Database } from "../../lib/supabase/database.types";
import { resolveDocumentTypeCode } from "./importer-mappings";
import type { RawRequirementDoc } from "./importer-merge";

export interface VisaScholarshipImportSummary {
  visasTotal: number;
  visasCreated: number;
  visasUpdated: number;
  visasUnchanged: number;
  scholarshipsTotal: number;
  scholarshipsCreated: number;
  scholarshipsUpdated: number;
  scholarshipsUnchanged: number;
  unmappedDocumentNames: string[];
  unmatchedUniversities: string[];
  protectedListsSkipped: Array<{ scope: "visa" | "scholarship"; key: string; reason: string }>;
  problems: Array<{ scope: "visa" | "scholarship"; key: string; reason: string }>;
}

export interface ImportRefContext {
  countryByName: Map<string, string>;
  docTypeIdByCode: Map<string, string>;
  fieldIdByCode: Map<string, string>;
  universityIdByName: Map<string, string>;
  protectedVisaIds: Set<string>;
  protectedScholarshipIds: Set<string>;
}

export interface MappedReqRow {
  document_type_id: string;
  needs_translation: boolean;
  legalisation_or_apostille: boolean | null;
  applies_to: string | null;
  source_label: string;
  notes: string | null;
}

function collectProtectedIds(rows: Array<{ list_kind: string; visa_type_id: string | null; scholarship_id: string | null; verified_at: string | null; edited_by_human: boolean }>) {
  const protectedVisaIds = new Set<string>();
  const protectedScholarshipIds = new Set<string>();
  for (const v of rows) {
    if (!v.edited_by_human && !v.verified_at) continue;
    if (v.list_kind === "visa" && v.visa_type_id) protectedVisaIds.add(v.visa_type_id);
    if (v.list_kind === "scholarship" && v.scholarship_id) protectedScholarshipIds.add(v.scholarship_id);
  }
  return { protectedVisaIds, protectedScholarshipIds };
}

export async function loadImportRefContext(sb: SupabaseClient<Database>): Promise<ImportRefContext> {
  const [countriesRes, docTypesRes, fieldsRes, unisRes, verifRes] = await Promise.all([
    sb.from("countries").select("id, name_en, name_fr"),
    sb.from("document_types").select("id, code"),
    sb.from("study_fields").select("id, code"),
    sb.from("universities").select("id, name").neq("kind", TRAINING_CENTER_KIND),
    sb
      .from("requirement_list_verifications")
      .select("list_kind, visa_type_id, scholarship_id, verified_at, edited_by_human")
      .in("list_kind", ["visa", "scholarship"]),
  ]);

  const countryByName = new Map<string, string>();
  for (const c of countriesRes.data ?? []) {
    countryByName.set(c.name_en.toLowerCase(), c.id);
    countryByName.set(c.name_fr.toLowerCase(), c.id);
  }
  const { protectedVisaIds, protectedScholarshipIds } = collectProtectedIds(verifRes.data ?? []);
  return {
    countryByName,
    docTypeIdByCode: new Map((docTypesRes.data ?? []).map((d) => [d.code, d.id])),
    fieldIdByCode: new Map((fieldsRes.data ?? []).map((f) => [f.code, f.id])),
    universityIdByName: new Map((unisRes.data ?? []).map((u) => [u.name.toLowerCase(), u.id])),
    protectedVisaIds,
    protectedScholarshipIds,
  };
}

function canonicalizeJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalizeJson);
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(obj).sort()) {
      sorted[key] = canonicalizeJson(obj[key]);
    }
    return sorted;
  }
  return value === undefined ? null : value;
}

export function stableJson(value: unknown): string {
  return JSON.stringify(canonicalizeJson(value));
}

function mergeDocIntoRow(existing: MappedReqRow, doc: RawRequirementDoc) {
  existing.needs_translation = existing.needs_translation || Boolean(doc.translation_required);
  existing.legalisation_or_apostille = existing.legalisation_or_apostille ?? doc.legalisation_or_apostille ?? null;
  const notesText = doc.details?.trim() || null;
  if (notesText && (!existing.notes || !existing.notes.includes(notesText))) {
    existing.notes = existing.notes ? `${existing.notes}\n${notesText}` : notesText;
  }
  if (!existing.source_label.includes(doc.name)) {
    existing.source_label = `${existing.source_label} / ${doc.name}`;
  }
}

export function mapRequiredDocuments(
  docs: ReadonlyArray<RawRequirementDoc> | null | undefined,
  ctx: ImportRefContext,
  unmappedSet: Set<string>,
  scholarshipLevels?: ReadonlyArray<string>,
): MappedReqRow[] {
  const byDocType = new Map<string, MappedReqRow>();
  for (const doc of docs ?? []) {
    const code = resolveDocumentTypeCode(doc.name, scholarshipLevels);
    const docTypeId = code ? ctx.docTypeIdByCode.get(code) : undefined;
    if (!docTypeId) {
      unmappedSet.add(doc.name);
      continue;
    }
    const existing = byDocType.get(docTypeId);
    if (existing) {
      mergeDocIntoRow(existing, doc);
      continue;
    }
    byDocType.set(docTypeId, {
      document_type_id: docTypeId,
      needs_translation: Boolean(doc.translation_required),
      legalisation_or_apostille: doc.legalisation_or_apostille ?? null,
      applies_to: doc.applies_to ?? null,
      source_label: doc.name,
      notes: doc.details?.trim() || null,
    });
  }
  return Array.from(byDocType.values()).sort((a, b) => a.document_type_id.localeCompare(b.document_type_id));
}

export function reqsChanged(
  existing: Array<Pick<MappedReqRow, "document_type_id" | "needs_translation" | "legalisation_or_apostille" | "applies_to" | "source_label" | "notes">>,
  next: MappedReqRow[],
): boolean {
  const norm = (rows: typeof existing) =>
    rows
      .map((r) => ({
        document_type_id: r.document_type_id,
        needs_translation: r.needs_translation,
        legalisation_or_apostille: r.legalisation_or_apostille ?? null,
        applies_to: r.applies_to ?? null,
        source_label: r.source_label ?? null,
        notes: r.notes ?? null,
      }))
      .sort((a, b) => a.document_type_id.localeCompare(b.document_type_id));
  return stableJson(norm(existing)) !== stableJson(norm(next));
}
