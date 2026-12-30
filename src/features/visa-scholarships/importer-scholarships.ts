import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../lib/supabase/database.types";
import {
  SCHOLARSHIP_UNIVERSITY_ALIASES,
  extractScholarshipFieldMatch,
  isMesrsScholarship,
  normalizeScholarshipLevel,
} from "./importer-mappings";
import type { RawScholarshipEntry } from "./importer-merge";
import {
  mapRequiredDocuments,
  reqsChanged,
  stableJson,
  type ImportRefContext,
  type MappedReqRow,
  type VisaScholarshipImportSummary,
} from "./importer-shared";

const optStr = (v?: string | null) => v ?? null;

function lookupCountryId(label: string | null, ctx: ImportRefContext): string | null {
  if (!label || label.toLowerCase() === "multiple") return null;
  return ctx.countryByName.get(label.toLowerCase()) ?? null;
}

function resolveScholarshipRefs(entry: RawScholarshipEntry, ctx: ImportRefContext, unmatchedUnis: Set<string>) {
  const countryLabel = entry.country ? entry.country.trim() || null : null;
  const countryId = lookupCountryId(countryLabel, ctx);
  const rawUni = entry.university ? entry.university.trim() || null : null;
  const aliased = rawUni ? SCHOLARSHIP_UNIVERSITY_ALIASES[rawUni] ?? rawUni : null;
  const universityId = aliased ? ctx.universityIdByName.get(aliased.toLowerCase()) ?? null : null;
  if (rawUni && !universityId) unmatchedUnis.add(rawUni);
  return { countryLabel, countryId, rawUni, universityId };
}

function buildScholarshipPayload(
  entry: RawScholarshipEntry,
  ctx: ImportRefContext,
  sourceName: string,
  unmatchedUnis: Set<string>,
) {
  const refs = resolveScholarshipRefs(entry, ctx, unmatchedUnis);
  const fieldMatch = extractScholarshipFieldMatch(entry.fields, ctx.fieldIdByCode);
  const elig = entry.eligibility_for_tunisians?.trim() || null;
  return {
    name: entry.name.trim(),
    provider: optStr(entry.provider),
    country_id: refs.countryId,
    country_label: refs.countryLabel,
    university_id: refs.universityId,
    university_name_raw: refs.rawUni,
    levels: (entry.levels ?? []).map(normalizeScholarshipLevel),
    fields: optStr(entry.fields),
    study_field_ids: fieldMatch.studyFieldIds,
    is_all_fields: fieldMatch.isAllFields,
    is_mesrs: isMesrsScholarship(entry.name, entry.provider),
    amount_text: optStr(entry.amount),
    duration_text: optStr(entry.duration),
    deadline_text: optStr(entry.deadline),
    url: optStr(entry.url),
    eligibility_for_tunisians: elig,
    how_to_apply: optStr(entry.how_to_apply),
    notes: optStr(entry.notes),
    source: sourceName,
    source_urls: entry.source_urls ?? [],
    raw_required_documents: entry.required_documents ?? [],
    last_checked_at: optStr(entry.last_checked),
    is_active: elig?.toLowerCase() !== "no",
  };
}

function scholarshipPayloadChanged(
  existing: Database["public"]["Tables"]["scholarships"]["Row"],
  next: ReturnType<typeof buildScholarshipPayload>,
): boolean {
  const scalars = [
    "provider", "country_id", "country_label", "university_id", "university_name_raw",
    "fields", "is_all_fields", "is_mesrs", "amount_text", "duration_text", "deadline_text",
    "url", "eligibility_for_tunisians", "how_to_apply", "notes", "source", "last_checked_at", "is_active",
  ] as const;
  for (const k of scalars) if (existing[k] !== next[k]) return true;
  if (stableJson([...existing.levels].sort()) !== stableJson([...next.levels].sort())) return true;
  if (stableJson([...existing.study_field_ids].sort()) !== stableJson([...next.study_field_ids].sort())) return true;
  if (stableJson(existing.source_urls) !== stableJson(next.source_urls)) return true;
  return stableJson(existing.raw_required_documents) !== stableJson(next.raw_required_documents);
}

async function updateExistingScholarship(opts: {
  sb: SupabaseClient<Database>;
  existing: Database["public"]["Tables"]["scholarships"]["Row"];
  existingReqs: MappedReqRow[];
  payload: ReturnType<typeof buildScholarshipPayload>;
  mappedReqs: MappedReqRow[];
  protectedIds: Set<string>;
  dryRun: boolean;
  summary: VisaScholarshipImportSummary;
}) {
  const reqDiff = reqsChanged(opts.existingReqs, opts.mappedReqs);
  const metaDiff = scholarshipPayloadChanged(opts.existing, opts.payload);
  if (!metaDiff && !reqDiff) {
    opts.summary.scholarshipsUnchanged += 1;
    return;
  }
  if (opts.protectedIds.has(opts.existing.id)) {
    opts.summary.scholarshipsUnchanged += 1;
    opts.summary.protectedListsSkipped.push({
      scope: "scholarship",
      key: opts.existing.name,
      reason: reqDiff ? "edited_or_verified_by_human (requirements differ)" : "edited_or_verified_by_human (metadata differs)",
    });
    return;
  }
  opts.summary.scholarshipsUpdated += 1;
  if (opts.dryRun) return;
  await opts.sb.from("scholarships").update(opts.payload).eq("id", opts.existing.id);
  if (!reqDiff) return;
  await opts.sb.from("scholarship_requirements").delete().eq("scholarship_id", opts.existing.id);
  if (opts.mappedReqs.length > 0) {
    await opts.sb.from("scholarship_requirements").insert(opts.mappedReqs.map((r) => ({ ...r, scholarship_id: opts.existing.id })));
  }
}

async function syncScholarshipRecord(opts: {
  sb: SupabaseClient<Database>;
  entry: RawScholarshipEntry;
  ctx: ImportRefContext;
  sourceName: string;
  dryRun: boolean;
  existing: Database["public"]["Tables"]["scholarships"]["Row"] | undefined;
  existingReqs: MappedReqRow[];
  unmappedDocs: Set<string>;
  unmatchedUnis: Set<string>;
  summary: VisaScholarshipImportSummary;
}) {
  const payload = buildScholarshipPayload(opts.entry, opts.ctx, opts.sourceName, opts.unmatchedUnis);
  const mappedReqs = mapRequiredDocuments(
    opts.entry.required_documents,
    opts.ctx,
    opts.unmappedDocs,
    payload.levels,
  );
  if (opts.existing) {
    await updateExistingScholarship({ sb: opts.sb, existing: opts.existing, existingReqs: opts.existingReqs, payload, mappedReqs, protectedIds: opts.ctx.protectedScholarshipIds, dryRun: opts.dryRun, summary: opts.summary });
    return;
  }
  opts.summary.scholarshipsCreated += 1;
  if (opts.dryRun) return;
  const { data: ins, error } = await opts.sb.from("scholarships").insert(payload).select("*").single();
  if (error || !ins) {
    opts.summary.problems.push({ scope: "scholarship", key: payload.name, reason: error ? error.message : "Insert failed" });
    return;
  }
  if (mappedReqs.length > 0) await opts.sb.from("scholarship_requirements").insert(mappedReqs.map((r) => ({ ...r, scholarship_id: ins.id })));
}

export async function upsertScholarships(opts: {
  sb: SupabaseClient<Database>;
  scholarships: RawScholarshipEntry[];
  ctx: ImportRefContext;
  sourceName: string;
  dryRun: boolean;
  unmappedDocs: Set<string>;
  unmatchedUnis: Set<string>;
  summary: VisaScholarshipImportSummary;
}) {
  const [rowsRes, reqsRes] = await Promise.all([
    opts.sb.from("scholarships").select("*"),
    opts.sb.from("scholarship_requirements").select("scholarship_id, document_type_id, needs_translation, legalisation_or_apostille, applies_to, source_label, notes"),
  ]);
  const byName = new Map((rowsRes.data ?? []).map((r) => [r.name, r]));
  const reqsBySch = new Map<string, MappedReqRow[]>();
  for (const r of reqsRes.data ?? []) {
    const arr = reqsBySch.get(r.scholarship_id) ?? [];
    arr.push(r as MappedReqRow);
    reqsBySch.set(r.scholarship_id, arr);
  }

  for (const entry of opts.scholarships) {
    const existing = byName.get(entry.name.trim());
    await syncScholarshipRecord({
      ...opts,
      entry,
      existing,
      existingReqs: existing ? reqsBySch.get(existing.id) ?? [] : [],
    });
  }
}
