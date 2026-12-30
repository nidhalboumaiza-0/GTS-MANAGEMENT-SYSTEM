import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../lib/supabase/database.types";
import {
  isNotesOnlyLongStayLink,
  mergeVisaScholarshipDatasets,
  visaScholarshipDatasetSchema,
  type RawVisaEntry,
} from "./importer-merge";
import { upsertScholarships } from "./importer-scholarships";
import {
  loadImportRefContext,
  mapRequiredDocuments,
  reqsChanged,
  stableJson,
  type ImportRefContext,
  type MappedReqRow,
  type VisaScholarshipImportSummary,
} from "./importer-shared";

export type { VisaScholarshipImportSummary } from "./importer-shared";

const optStr = (v?: string | null) => v ?? null;

function buildVisaPayload(
  entry: RawVisaEntry,
  countryId: string,
  docsSourceId: string | null,
  sourceName: string,
) {
  return {
    country_id: countryId,
    visa_type: entry.visa_type,
    visa_name: optStr(entry.visa_name),
    docs_source_visa_type_id: docsSourceId,
    visa_fee: optStr(entry.visa_fee),
    other_fees: optStr(entry.other_fees),
    processing_time: optStr(entry.processing_time),
    financial_requirement: optStr(entry.financial_requirement),
    where_to_apply: optStr(entry.where_to_apply),
    how_to_apply: optStr(entry.how_to_apply),
    after_arrival: optStr(entry.after_arrival),
    notes: optStr(entry.notes),
    source: sourceName,
    source_urls: entry.source_urls ?? [],
    raw_required_documents: entry.required_documents ?? [],
    last_checked_at: optStr(entry.last_checked),
    is_active: true,
  };
}

function visaPayloadChanged(
  existing: Database["public"]["Tables"]["visa_types"]["Row"],
  next: ReturnType<typeof buildVisaPayload>,
): boolean {
  const scalarKeys = [
    "visa_name", "docs_source_visa_type_id", "visa_fee", "other_fees",
    "processing_time", "financial_requirement", "where_to_apply",
    "how_to_apply", "after_arrival", "notes", "source", "last_checked_at", "is_active",
  ] as const;
  for (const k of scalarKeys) if (existing[k] !== next[k]) return true;
  if (stableJson(existing.source_urls) !== stableJson(next.source_urls)) return true;
  return stableJson(existing.raw_required_documents) !== stableJson(next.raw_required_documents);
}

async function replaceVisaReqs(
  sb: SupabaseClient<Database>,
  visaId: string,
  countryId: string,
  entry: RawVisaEntry,
  mappedReqs: MappedReqRow[],
  sourceName: string,
) {
  await sb.from("visa_requirements").delete().eq("visa_type_id", visaId);
  if (mappedReqs.length === 0) return;
  await sb.from("visa_requirements").insert(
    mappedReqs.map((r) => ({ ...r, visa_type_id: visaId, country_id: countryId, visa_type: entry.visa_type, source: sourceName, last_checked_at: entry.last_checked ?? null })),
  );
}

async function updateExistingVisa(opts: {
  sb: SupabaseClient<Database>;
  existing: Database["public"]["Tables"]["visa_types"]["Row"];
  existingReqs: MappedReqRow[];
  countryId: string;
  entry: RawVisaEntry;
  payload: ReturnType<typeof buildVisaPayload>;
  mappedReqs: MappedReqRow[];
  sourceName: string;
  protectedIds: Set<string>;
  dryRun: boolean;
  summary: VisaScholarshipImportSummary;
}) {
  const reqDiff = reqsChanged(opts.existingReqs, opts.mappedReqs);
  const metaDiff = visaPayloadChanged(opts.existing, opts.payload);
  if (!metaDiff && !reqDiff) {
    opts.summary.visasUnchanged += 1;
    return;
  }
  if (opts.protectedIds.has(opts.existing.id)) {
    opts.summary.visasUnchanged += 1;
    opts.summary.protectedListsSkipped.push({
      scope: "visa",
      key: `${opts.entry.country}::${opts.entry.visa_type}`,
      reason: reqDiff ? "edited_or_verified_by_human (requirements differ)" : "edited_or_verified_by_human (metadata differs)",
    });
    return;
  }
  opts.summary.visasUpdated += 1;
  if (opts.dryRun) return;
  await opts.sb.from("visa_types").update(opts.payload).eq("id", opts.existing.id);
  if (reqDiff) await replaceVisaReqs(opts.sb, opts.existing.id, opts.countryId, opts.entry, opts.mappedReqs, opts.sourceName);
}

async function insertNewVisa(opts: {
  sb: SupabaseClient<Database>;
  countryId: string;
  entry: RawVisaEntry;
  payload: ReturnType<typeof buildVisaPayload>;
  mappedReqs: MappedReqRow[];
  sourceName: string;
  dryRun: boolean;
  byKey: Map<string, Database["public"]["Tables"]["visa_types"]["Row"]>;
  summary: VisaScholarshipImportSummary;
}) {
  opts.summary.visasCreated += 1;
  if (opts.dryRun) return;
  const { data: ins, error } = await opts.sb.from("visa_types").insert(opts.payload).select("*").single();
  if (error || !ins) {
    opts.summary.problems.push({ scope: "visa", key: opts.entry.visa_type, reason: error ? error.message : "Insert failed" });
    return;
  }
  opts.byKey.set(`${opts.countryId}::${opts.entry.visa_type}`, ins);
  if (opts.mappedReqs.length > 0) await replaceVisaReqs(opts.sb, ins.id, opts.countryId, opts.entry, opts.mappedReqs, opts.sourceName);
}

async function syncVisaRecord(opts: {
  sb: SupabaseClient<Database>;
  entry: RawVisaEntry;
  ctx: ImportRefContext;
  sourceName: string;
  dryRun: boolean;
  byKey: Map<string, Database["public"]["Tables"]["visa_types"]["Row"]>;
  reqsByVisa: Map<string, MappedReqRow[]>;
  unmappedDocs: Set<string>;
  summary: VisaScholarshipImportSummary;
}) {
  const countryId = opts.ctx.countryByName.get(opts.entry.country.toLowerCase());
  if (!countryId) { opts.summary.problems.push({ scope: "visa", key: `${opts.entry.country}::${opts.entry.visa_type}`, reason: "Unknown country" }); return; }
  const linked = isNotesOnlyLongStayLink(opts.entry);
  const longStay = linked ? opts.byKey.get(`${countryId}::long_stay_student`)?.id ?? null : null;
  if (linked && !longStay && !opts.dryRun) { opts.summary.problems.push({ scope: "visa", key: `${opts.entry.country}::${opts.entry.visa_type}`, reason: "Missing long_stay_student reference" }); return; }

  const payload = buildVisaPayload(opts.entry, countryId, longStay, opts.sourceName);
  const mappedReqs = linked ? [] : mapRequiredDocuments(opts.entry.required_documents, opts.ctx, opts.unmappedDocs);
  const existing = opts.byKey.get(`${countryId}::${opts.entry.visa_type}`);
  if (existing) {
    await updateExistingVisa({ sb: opts.sb, existing, existingReqs: opts.reqsByVisa.get(existing.id) ?? [], countryId, entry: opts.entry, payload, mappedReqs, sourceName: opts.sourceName, protectedIds: opts.ctx.protectedVisaIds, dryRun: opts.dryRun, summary: opts.summary });
    return;
  }
  await insertNewVisa({ sb: opts.sb, countryId, entry: opts.entry, payload, mappedReqs, sourceName: opts.sourceName, dryRun: opts.dryRun, byKey: opts.byKey, summary: opts.summary });
}

async function upsertVisas(opts: {
  sb: SupabaseClient<Database>;
  visas: RawVisaEntry[];
  ctx: ImportRefContext;
  sourceName: string;
  dryRun: boolean;
  unmappedDocs: Set<string>;
  summary: VisaScholarshipImportSummary;
}) {
  const [rowsRes, reqsRes] = await Promise.all([
    opts.sb.from("visa_types").select("*"),
    opts.sb.from("visa_requirements").select("visa_type_id, document_type_id, needs_translation, legalisation_or_apostille, applies_to, source_label, notes"),
  ]);
  const byKey = new Map((rowsRes.data ?? []).map((r) => [`${r.country_id}::${r.visa_type}`, r]));
  const reqsByVisa = new Map<string, MappedReqRow[]>();
  for (const r of reqsRes.data ?? []) {
    const arr = reqsByVisa.get(r.visa_type_id) ?? [];
    arr.push(r as MappedReqRow);
    reqsByVisa.set(r.visa_type_id, arr);
  }
  const ordered = [...opts.visas].sort((a, b) => Number(isNotesOnlyLongStayLink(a)) - Number(isNotesOnlyLongStayLink(b)));
  for (const entry of ordered) await syncVisaRecord({ ...opts, entry, byKey, reqsByVisa });
}

export async function runVisaScholarshipImport(opts: {
  supabase: SupabaseClient<Database>;
  baseJson: unknown;
  additionsJson: unknown;
  sourceName?: string;
  dryRun?: boolean;
}): Promise<VisaScholarshipImportSummary> {
  const { visas, scholarships } = mergeVisaScholarshipDatasets(
    visaScholarshipDatasetSchema.parse(opts.baseJson),
    visaScholarshipDatasetSchema.parse(opts.additionsJson),
  );
  const ctx = await loadImportRefContext(opts.supabase);
  const unmappedDocs = new Set<string>();
  const unmatchedUnis = new Set<string>();
  const summary: VisaScholarshipImportSummary = {
    visasTotal: visas.length, visasCreated: 0, visasUpdated: 0, visasUnchanged: 0,
    scholarshipsTotal: scholarships.length, scholarshipsCreated: 0, scholarshipsUpdated: 0, scholarshipsUnchanged: 0,
    unmappedDocumentNames: [], unmatchedUniversities: [], protectedListsSkipped: [], problems: [],
  };
  const sourceName = opts.sourceName ?? "tunisian_student_visa_scholarships.json + additions_2026-12-18";
  await upsertVisas({ sb: opts.supabase, visas, ctx, sourceName, dryRun: Boolean(opts.dryRun), unmappedDocs, summary });
  await upsertScholarships({ sb: opts.supabase, scholarships, ctx, sourceName, dryRun: Boolean(opts.dryRun), unmappedDocs, unmatchedUnis, summary });
  summary.unmappedDocumentNames = Array.from(unmappedDocs).sort();
  summary.unmatchedUniversities = Array.from(unmatchedUnis).sort();
  return summary;
}
