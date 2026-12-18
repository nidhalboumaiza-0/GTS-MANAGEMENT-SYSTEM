import { z } from "zod";

export const rawRequirementDocSchema = z.object({
  name: z.string().trim().min(1),
  applies_to: z.string().trim().nullish(),
  details: z.string().trim().nullish(),
  legalisation_or_apostille: z.boolean().nullish(),
  translation_required: z.boolean().nullish(),
});

export const rawVisaEntrySchema = z.object({
  country: z.string().trim().min(1),
  visa_type: z.string().trim().min(1),
  visa_name: z.string().trim().nullish(),
  visa_fee: z.string().trim().nullish(),
  other_fees: z.string().trim().nullish(),
  processing_time: z.string().trim().nullish(),
  financial_requirement: z.string().trim().nullish(),
  where_to_apply: z.string().trim().nullish(),
  how_to_apply: z.string().trim().nullish(),
  after_arrival: z.string().trim().nullish(),
  notes: z.string().trim().nullish(),
  required_documents: z.array(rawRequirementDocSchema).nullish(),
  source_urls: z.array(z.string().trim()).nullish(),
  last_checked: z.string().trim().nullish(),
});

export const rawScholarshipEntrySchema = z.object({
  name: z.string().trim().min(1),
  provider: z.string().trim().nullish(),
  country: z.string().trim().nullish(),
  university: z.string().trim().nullish(),
  levels: z.array(z.string().trim()).nullish(),
  fields: z.string().trim().nullish(),
  amount: z.string().trim().nullish(),
  duration: z.string().trim().nullish(),
  deadline: z.string().trim().nullish(),
  url: z.string().trim().nullish(),
  eligibility_for_tunisians: z.string().trim().nullish(),
  how_to_apply: z.string().trim().nullish(),
  notes: z.string().trim().nullish(),
  required_documents: z.array(rawRequirementDocSchema).nullish(),
  source_urls: z.array(z.string().trim()).nullish(),
  last_checked: z.string().trim().nullish(),
});

export const visaScholarshipDatasetSchema = z.object({
  generated_on: z.string().optional(),
  visa: z.array(rawVisaEntrySchema).default([]),
  scholarships: z.array(rawScholarshipEntrySchema).default([]),
  document_names: z.array(z.string()).optional(),
});

export type RawRequirementDoc = z.infer<typeof rawRequirementDocSchema>;
export type RawVisaEntry = z.infer<typeof rawVisaEntrySchema>;
export type RawScholarshipEntry = z.infer<typeof rawScholarshipEntrySchema>;
export type VisaScholarshipDataset = z.infer<typeof visaScholarshipDatasetSchema>;

function isEmptyValue(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  if (typeof val === "string") return val.trim().length === 0;
  if (Array.isArray(val)) return val.length === 0;
  return false;
}

function mergeStringUrls(a?: string[] | null, b?: string[] | null): string[] {
  const seen = new Set<string>();
  for (const item of [...(a ?? []), ...(b ?? [])]) {
    const trimmed = item.trim();
    if (trimmed) seen.add(trimmed);
  }
  return Array.from(seen).sort();
}

function mergeLastChecked(a?: string | null, b?: string | null): string | null {
  const cleanA = a?.trim() || null;
  const cleanB = b?.trim() || null;
  if (!cleanA) return cleanB;
  if (!cleanB) return cleanA;
  return cleanB > cleanA ? cleanB : cleanA;
}

function mergeNotes(existing?: string | null, incoming?: string | null): string | null {
  const a = existing?.trim() || null;
  const b = incoming?.trim() || null;
  if (!a) return b;
  if (!b || a === b || a.includes(b)) return a;
  return `${a}\n\n${b}`;
}

export function pickFillOnly<T extends string>(existing?: T | null, incoming?: T | null): T | null {
  return isEmptyValue(existing) ? (isEmptyValue(incoming) ? null : incoming ?? null) : existing ?? null;
}

export function mergeVisaEntry(existing: RawVisaEntry, addition: RawVisaEntry): RawVisaEntry {
  return {
    country: existing.country,
    visa_type: existing.visa_type,
    visa_name: pickFillOnly(existing.visa_name, addition.visa_name),
    visa_fee: pickFillOnly(existing.visa_fee, addition.visa_fee),
    other_fees: pickFillOnly(existing.other_fees, addition.other_fees),
    processing_time: pickFillOnly(existing.processing_time, addition.processing_time),
    financial_requirement: pickFillOnly(existing.financial_requirement, addition.financial_requirement),
    where_to_apply: pickFillOnly(existing.where_to_apply, addition.where_to_apply),
    how_to_apply: pickFillOnly(existing.how_to_apply, addition.how_to_apply),
    after_arrival: pickFillOnly(existing.after_arrival, addition.after_arrival),
    notes: mergeNotes(existing.notes, addition.notes),
    required_documents: isEmptyValue(existing.required_documents)
      ? addition.required_documents ?? []
      : existing.required_documents,
    source_urls: mergeStringUrls(existing.source_urls, addition.source_urls),
    last_checked: mergeLastChecked(existing.last_checked, addition.last_checked),
  };
}

export function mergeScholarshipEntry(
  existing: RawScholarshipEntry,
  addition: RawScholarshipEntry,
): RawScholarshipEntry {
  return {
    name: existing.name,
    provider: pickFillOnly(existing.provider, addition.provider),
    country: pickFillOnly(existing.country, addition.country),
    university: pickFillOnly(existing.university, addition.university),
    levels: isEmptyValue(existing.levels) ? addition.levels ?? [] : existing.levels,
    fields: pickFillOnly(existing.fields, addition.fields),
    amount: pickFillOnly(existing.amount, addition.amount),
    duration: pickFillOnly(existing.duration, addition.duration),
    deadline: pickFillOnly(existing.deadline, addition.deadline),
    url: pickFillOnly(existing.url, addition.url),
    eligibility_for_tunisians: pickFillOnly(
      existing.eligibility_for_tunisians,
      addition.eligibility_for_tunisians,
    ),
    how_to_apply: pickFillOnly(existing.how_to_apply, addition.how_to_apply),
    notes: mergeNotes(existing.notes, addition.notes),
    required_documents: isEmptyValue(existing.required_documents)
      ? addition.required_documents ?? []
      : existing.required_documents,
    source_urls: mergeStringUrls(existing.source_urls, addition.source_urls),
    last_checked: mergeLastChecked(existing.last_checked, addition.last_checked),
  };
}

export function isNotesOnlyLongStayLink(entry: RawVisaEntry): boolean {
  const hasDocs = (entry.required_documents?.length ?? 0) > 0;
  if (hasDocs || entry.visa_type === "long_stay_student") return false;
  return Boolean(entry.notes && /same as the long-stay student visa/i.test(entry.notes));
}

export function mergeVisaScholarshipDatasets(
  base: VisaScholarshipDataset,
  additions: VisaScholarshipDataset,
): { visas: RawVisaEntry[]; scholarships: RawScholarshipEntry[] } {
  const visaMap = new Map<string, RawVisaEntry>();
  for (const v of base.visa) visaMap.set(`${v.country}::${v.visa_type}`, v);
  for (const v of additions.visa) {
    const key = `${v.country}::${v.visa_type}`;
    const prev = visaMap.get(key);
    visaMap.set(key, prev ? mergeVisaEntry(prev, v) : v);
  }

  const schMap = new Map<string, RawScholarshipEntry>();
  for (const s of base.scholarships) schMap.set(s.name, s);
  for (const s of additions.scholarships) {
    const prev = schMap.get(s.name);
    schMap.set(s.name, prev ? mergeScholarshipEntry(prev, s) : s);
  }

  return {
    visas: Array.from(visaMap.values()),
    scholarships: Array.from(schMap.values()),
  };
}
