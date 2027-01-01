import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../lib/supabase/database.types";
import { TRAINING_CENTER_KIND } from "./catalog-kinds";
import { mapTrainingDomainLabel } from "./training-domain-map";
import { normalizeWebsiteHost, type NormalizedCentre, type NormalizedProgramme } from "./training-parsers";

// Narrowed untyped query shape until `npm run db:types` succeeds with GTS SOLUTION CLI token.
export type LooseRow = Record<string, unknown>;
type LooseQuery = {
  select: (cols: string) => LooseQuery;
  eq: (col: string, val: unknown) => LooseQuery;
  neq: (col: string, val: unknown) => LooseQuery;
  in: (col: string, vals: unknown[]) => LooseQuery;
  not: (col: string, op: string, val: unknown) => LooseQuery;
  range: (from: number, to: number) => Promise<{ data: LooseRow[] | null; error: { message: string } | null }>;
  insert: (vals: LooseRow | LooseRow[]) => LooseQuery;
  update: (vals: LooseRow) => LooseQuery;
  upsert: (vals: LooseRow, opts?: { onConflict?: string }) => Promise<{ error: { message: string } | null }>;
  delete: () => LooseQuery;
  single: () => Promise<{ data: LooseRow | null; error: { message: string } | null }>;
  then: PromiseLike<{ data: LooseRow[] | null; error: { message: string } | null }>["then"];
};
export type UntypedDb = { from: (table: string) => LooseQuery };

export interface LoadedTrainingContext {
  countryByCode: Map<string, string>;
  formationProLevelId: string;
  fieldIdByCode: Map<string, string>;
  existingCentreByKey: Map<string, LooseRow>;
  existingDetailsById: Map<string, LooseRow>;
  existingLevelsByUniv: Map<string, Set<string>>;
  existingFieldsByUniv: Map<string, Set<string>>;
  existingProgsByUniv: Map<string, Map<string, LooseRow>>;
  universityIdByHost: Map<string, string>;
}

async function fetchPaged(makePage: (from: number, to: number) => PromiseLike<{ data: LooseRow[] | null; error: { message: string } | null }>): Promise<LooseRow[]> {
  const all: LooseRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await makePage(from, from + 999);
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) break;
    all.push(...data);
    if (data.length < 1000) break;
  }
  return all;
}

function groupIdsByUniv(rows: LooseRow[], key: string): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const r of rows) {
    const uid = r.university_id as string;
    const set = map.get(uid) ?? new Set<string>();
    set.add(r[key] as string);
    map.set(uid, set);
  }
  return map;
}

function indexExistingUnivs(rows: LooseRow[]) {
  const existingCentreByKey = new Map<string, LooseRow>();
  const universityIdByHost = new Map<string, string>();
  for (const u of rows) {
    if (u.kind === TRAINING_CENTER_KIND && typeof u.source_key === "string") {
      existingCentreByKey.set(u.source_key, u);
      continue;
    }
    if (u.kind === "platform") continue;
    const host = normalizeWebsiteHost(u.website_url as string | null);
    if (host && !universityIdByHost.has(host)) universityIdByHost.set(host, u.id as string);
  }
  return { existingCentreByKey, universityIdByHost };
}

function indexProgrammes(rows: LooseRow[]): Map<string, Map<string, LooseRow>> {
  const out = new Map<string, Map<string, LooseRow>>();
  for (const p of rows) {
    const uid = p.university_id as string;
    const map = out.get(uid) ?? new Map<string, LooseRow>();
    map.set(p.source_key as string, p);
    out.set(uid, map);
  }
  return out;
}

export async function loadTrainingContext(sb: SupabaseClient<Database>): Promise<LoadedTrainingContext> {
  const db = sb as unknown as UntypedDb;
  const [countries, levels, fields, existingUnivs, details, univLevels, univFields, progs] = await Promise.all([
    fetchPaged((f, t) => db.from("countries").select("id, code").range(f, t)),
    fetchPaged((f, t) => db.from("levels").select("id, code").range(f, t)),
    fetchPaged((f, t) => db.from("study_fields").select("id, code").range(f, t)),
    fetchPaged((f, t) => db.from("universities").select("id, kind, source_key, country_id, name, city, region, website_url, contact_email, phone, accepts_tunisian, language_requirement, teaching_languages, notes, is_free, default_fee_amount, fee_currency").range(f, t)),
    fetchPaged((f, t) => db.from("training_center_details").select("*").range(f, t)),
    fetchPaged((f, t) => db.from("university_levels").select("university_id, level_id").range(f, t)),
    fetchPaged((f, t) => db.from("university_study_fields").select("university_id, study_field_id").range(f, t)),
    fetchPaged((f, t) => db.from("university_programs").select("id, university_id, source_key, name, diploma_name, study_field_id, level_id, teaching_language, tuition_text, duration_months, eqf_level, is_apprenticeship, intake_months, application_deadline_text, is_free, fee_amount, fee_currency").not("source_key", "is", null).range(f, t)),
  ]);

  const formationPro = levels.find((l) => l.code === "formation_pro");
  if (!formationPro) throw new Error("Missing level formation_pro — apply Module 20A migration first.");
  const { existingCentreByKey, universityIdByHost } = indexExistingUnivs(existingUnivs);

  return {
    countryByCode: new Map(countries.map((c) => [String(c.code).toLowerCase(), c.id as string])),
    formationProLevelId: formationPro.id as string,
    fieldIdByCode: new Map(fields.map((f) => [f.code as string, f.id as string])),
    existingCentreByKey,
    existingDetailsById: new Map(details.map((d) => [d.university_id as string, d])),
    existingLevelsByUniv: groupIdsByUniv(univLevels, "level_id"),
    existingFieldsByUniv: groupIdsByUniv(univFields, "study_field_id"),
    existingProgsByUniv: indexProgrammes(progs),
    universityIdByHost,
  };
}

const sameArr = (a: unknown, b: unknown) => JSON.stringify([...((a as unknown[]) ?? [])]) === JSON.stringify([...((b as unknown[]) ?? [])]);
const sameScalar = (a: unknown, b: unknown) => (a === undefined ? null : a) === (b === undefined ? null : b);

export function buildCentreDbPayload(c: NormalizedCentre, countryId: string, sourceName: string): LooseRow {
  return {
    kind: TRAINING_CENTER_KIND, source_key: c.sourceKey, country_id: countryId, name: c.name,
    city: c.city, region: c.region, website_url: c.websiteUrl, contact_email: c.contactEmail, phone: c.phone,
    accepts_tunisian: c.acceptsTunisian, language_requirement: c.languageLevel, teaching_languages: c.teachingLanguages,
    offers_doctorate: false, notes: c.notes, source: sourceName,
    last_checked_at: c.lastCheckedOn ? `${c.lastCheckedOn}T00:00:00.000Z` : null,
    // Application fee columns NEVER receive tuition; null fee means unknown, not charged.
    is_free: true, default_fee_amount: null, fee_currency: null,
  };
}

export function buildDetailDbPayload(c: NormalizedCentre, relatedUniversityId: string | null): LooseRow {
  return {
    name_en: c.nameEn, ownership: c.ownership, accepts_non_eu: c.acceptsNonEu, student_visa: c.studentVisa,
    visa_type: c.visaType, visa_notes: c.visaNotes, state_recognised: c.stateRecognised, recognition: c.recognition,
    accommodation_help: c.accommodationHelp, minimum_diploma: c.minimumDiploma, entrance_selection: c.entranceSelection,
    language_level: c.languageLevel, age_requirement: c.ageRequirement, source_urls: c.sourceUrls,
    last_checked_on: c.lastCheckedOn, related_university_id: relatedUniversityId,
  };
}

export function buildProgrammeDbPayload(p: NormalizedProgramme, univId: string, levelId: string, studyFieldId: string | null): LooseRow {
  return {
    university_id: univId, source_key: p.sourceKey, name: p.name, diploma_name: p.diplomaName,
    study_field_id: studyFieldId, level_id: levelId, teaching_language: p.teachingLanguageText,
    tuition_text: p.tuitionText, duration_months: p.durationMonths, eqf_level: p.eqfLevel,
    is_apprenticeship: p.isApprenticeship, intake_months: p.intakeMonths, application_deadline_text: p.applicationDeadlineText,
    // Tuition NEVER goes into fee_amount / fee_currency / is_free.
    is_free: true, fee_amount: null, fee_currency: null,
  };
}

export function centreDiffers(existing: LooseRow, next: LooseRow): boolean {
  const scalars = ["country_id", "name", "city", "region", "website_url", "contact_email", "phone", "accepts_tunisian", "language_requirement", "notes", "is_free", "default_fee_amount", "fee_currency"];
  return scalars.some((k) => !sameScalar(existing[k], next[k])) || !sameArr(existing.teaching_languages, next.teaching_languages);
}

export function detailDiffers(existing: LooseRow | undefined, next: LooseRow): boolean {
  if (!existing) return true;
  const scalars = ["name_en", "ownership", "accepts_non_eu", "student_visa", "visa_type", "visa_notes", "state_recognised", "recognition", "accommodation_help", "minimum_diploma", "entrance_selection", "language_level", "age_requirement", "last_checked_on", "related_university_id"];
  return scalars.some((k) => !sameScalar(existing[k], next[k])) || !sameArr(existing.source_urls, next.source_urls);
}

export function programmeDiffers(existing: LooseRow, next: LooseRow): boolean {
  const scalars = ["name", "diploma_name", "study_field_id", "level_id", "teaching_language", "tuition_text", "eqf_level", "is_apprenticeship", "application_deadline_text", "is_free", "fee_amount", "fee_currency"];
  if (scalars.some((k) => !sameScalar(existing[k], next[k]))) return true;
  return Number(existing.duration_months ?? -1) !== Number(next.duration_months ?? -1) || !sameArr(existing.intake_months, next.intake_months);
}

export function resolveCentreFieldLinks(c: NormalizedCentre, fieldIdByCode: Map<string, string>, unmapped: Set<string>): Array<{ studyFieldId: string; sourceLabel: string }> {
  const seen = new Map<string, string>();
  for (const label of c.domains) {
    const code = mapTrainingDomainLabel(label);
    const fid = code ? fieldIdByCode.get(code) : undefined;
    if (!code || !fid) { unmapped.add(label); continue; }
    if (!seen.has(fid)) seen.set(fid, label);
  }
  return [...seen.entries()].map(([studyFieldId, sourceLabel]) => ({ studyFieldId, sourceLabel }));
}
