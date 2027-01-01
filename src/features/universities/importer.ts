import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "../../lib/supabase/database.types";
import { TRAINING_CENTER_KIND } from "./catalog-kinds";

export const DEFAULT_SOURCE_NAME = "universities_tunisian_students.json";
export const DEFAULT_SOURCE_CHECKED_AT = "2026-12-17T00:00:00.000Z";
export const TEACHING_LANGUAGES = ["french", "english", "german", "italian", "spanish", "portuguese", "romanian"] as const;
export type TeachingLanguage = (typeof TEACHING_LANGUAGES)[number];

export const importUniversityEntrySchema = z.object({
  country: z.string().trim().min(1),
  name: z.string().trim().min(1),
  city: z.string().trim().nullish(),
  region: z.string().trim().nullish(),
  website: z.string().trim().nullish(),
  degree_levels: z.array(z.string().trim()).optional().default([]),
  specialties: z.array(z.string().trim()).optional().default([]),
  contact_email: z.string().trim().nullish(),
  phone: z.string().trim().nullish(),
  accepts_tunisian: z.boolean().optional().default(true),
  how_to_apply: z.string().trim().nullish(),
  language_requirement: z.string().trim().nullish(),
  required_documents_licence: z.array(z.string().trim()).optional().default([]),
  required_documents_master: z.array(z.string().trim()).optional().default([]),
  offers_doctorate: z.boolean().optional().default(false),
  doctorate_how_to_apply: z.string().trim().nullish(),
  doctorate_language_requirement: z.string().trim().nullish(),
  required_documents_doctorate: z.array(z.string().trim()).optional().default([]),
});

export type ImportUniversityEntry = z.infer<typeof importUniversityEntrySchema>;
export interface ImportProblem { index: number; name: string; country: string; reason: string; }
export interface UniversityImportSummary {
  totalParsed: number; created: number; updated: number; unchanged: number;
  unmappedSpecialties: string[]; problems: ImportProblem[];
}

const LANG_PATTERNS: ReadonlyArray<{ lang: TeachingLanguage; regex: RegExp }> = [
  { lang: "french", regex: /\b(french|fran[cç]ais|francophone|delf|dalf|tcf|tef)\b/i },
  { lang: "english", regex: /\b(english|anglais|ielts|toefl|cambridge|toeic)\b/i },
  { lang: "german", regex: /\b(german|allemand|deutsch|testdaf|dsh|goethe|telc)\b/i },
  { lang: "italian", regex: /\b(italian|italien|italiano|cils|celi|plida)\b/i },
  { lang: "spanish", regex: /\b(spanish|espagnol|espa[nñ]ol|castilian|dele|siele)\b/i },
  { lang: "portuguese", regex: /\b(portuguese|portugais|portugu[eê]s|caple|ciple)\b/i },
  { lang: "romanian", regex: /\b(romanian|roumain|rom[aâ]n[aă])\b/i },
];
const COUNTRY_DEFAULT_LANGS: Record<string, readonly TeachingLanguage[]> = {
  fr: ["french"], de: ["german"], it: ["italian"], es: ["spanish"],
  pt: ["portuguese"], ro: ["romanian"], ch: ["french", "german", "italian"],
};
const cleanOpt = (s?: string | null) => s?.trim() || null;

export function detectTeachingLanguages(langReq: string | null | undefined, docLangReq: string | null | undefined, countryCode: string): TeachingLanguage[] {
  const combined = `${langReq ?? ""}\n${docLangReq ?? ""}`
    .replace(/\b(?:no|not|without|exempt from)\s+(?:proof\s+of\s+)?(?:any\s+)?(?:french|english|german|italian|spanish|portuguese|romanian)\b/gi, " ")
    .replace(/\b(?:french|english|german|italian|spanish|portuguese|romanian)\s+(?:is\s+)?not\s+required\b/gi, " ");
  const found = LANG_PATTERNS.filter((p) => p.regex.test(combined)).map((p) => p.lang);
  if (found.length > 0) return [...new Set(found)].sort();
  return [...(COUNTRY_DEFAULT_LANGS[countryCode.toLowerCase()] ?? [])].sort();
}

export function buildSourceKey(country: string, name: string): string {
  return `${country.trim()}::${name.trim()}`;
}

export function parseImportPayload(rawJson: unknown): { entries: ImportUniversityEntry[]; problems: ImportProblem[] } {
  if (!Array.isArray(rawJson)) return { entries: [], problems: [{ index: -1, name: "", country: "", reason: "Expected JSON array" }] };
  const entries: ImportUniversityEntry[] = [];
  const problems: ImportProblem[] = [];
  for (let i = 0; i < rawJson.length; i += 1) {
    const parsed = importUniversityEntrySchema.safeParse(rawJson[i]);
    if (parsed.success) { entries.push(parsed.data); continue; }
    const rawName = (rawJson[i] as Record<string, unknown> | null)?.name;
    problems.push({ index: i, name: typeof rawName === "string" ? rawName : "", country: "", reason: "Invalid university record shape" });
  }
  return { entries, problems };
}

type UnivSelectRow = Pick<
  Database["public"]["Tables"]["universities"]["Row"],
  "id" | "source_key" | "country_id" | "name" | "city" | "region" | "website_url" | "contact_email" | "phone" | "accepts_tunisian" | "how_to_apply" | "language_requirement" | "teaching_languages" | "offers_doctorate" | "doctorate_how_to_apply" | "doctorate_language_requirement" | "required_documents"
>;
type ExistingUniv = UnivSelectRow & { levelIds: Set<string>; fieldIds: Set<string> };
interface ImportContext {
  countryByName: Map<string, { id: string; code: string }>;
  levelByCode: Map<string, string>;
  aliasToFieldId: Map<string, string>;
  existingByKey: Map<string, ExistingUniv>;
}

async function fetchAllRows<T>(fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null }>): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await fetchPage(from, from + 999);
    if (!data || data.length === 0) break;
    all.push(...data);
    if (data.length < 1000) break;
  }
  return all;
}

function indexByUniv<T extends { university_id: string }>(rows: T[], pick: (r: T) => string): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const row of rows) { const set = map.get(row.university_id) ?? new Set<string>(); set.add(pick(row)); map.set(row.university_id, set); }
  return map;
}

async function loadImportContext(sb: SupabaseClient<Database>): Promise<ImportContext> {
  const [countriesRes, levelsRes, aliasesRes, univRows, levelRows, fieldRows] = await Promise.all([
    sb.from("countries").select("id, code, name_en, name_fr"),
    sb.from("levels").select("id, code"),
    sb.from("study_field_aliases").select("label, study_field_id"),
    fetchAllRows((from, to) => sb.from("universities").select("id, source_key, country_id, name, city, region, website_url, contact_email, phone, accepts_tunisian, how_to_apply, language_requirement, teaching_languages, offers_doctorate, doctorate_how_to_apply, doctorate_language_requirement, required_documents").not("source_key", "is", null).neq("kind", TRAINING_CENTER_KIND).range(from, to)),
    fetchAllRows((from, to) => sb.from("university_levels").select("university_id, level_id").range(from, to)),
    fetchAllRows((from, to) => sb.from("university_study_fields").select("university_id, study_field_id").range(from, to)),
  ]);

  const countryByName = new Map<string, { id: string; code: string }>();
  for (const c of countriesRes.data ?? []) { countryByName.set(c.name_en.toLowerCase(), { id: c.id, code: c.code }); countryByName.set(c.name_fr.toLowerCase(), { id: c.id, code: c.code }); }
  const levelMap = indexByUniv(levelRows, (r) => r.level_id);
  const fieldMap = indexByUniv(fieldRows, (r) => r.study_field_id);
  const existingByKey = new Map<string, ExistingUniv>();
  for (const u of univRows) if (u.source_key) existingByKey.set(u.source_key, { ...u, levelIds: levelMap.get(u.id) ?? new Set(), fieldIds: fieldMap.get(u.id) ?? new Set() });

  return {
    countryByName,
    levelByCode: new Map((levelsRes.data ?? []).map((l) => [l.code.toLowerCase(), l.id])),
    aliasToFieldId: new Map((aliasesRes.data ?? []).map((a) => [a.label, a.study_field_id])),
    existingByKey,
  };
}

function normalizeDocsJson(raw: unknown): string {
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return JSON.stringify({ doctorate: obj.doctorate ?? [], licence: obj.licence ?? [], master: obj.master ?? [] });
}

function buildPayload(entry: ImportUniversityEntry, country: { id: string; code: string }, sourceName: string) {
  return {
    kind: "university" as const,
    source_key: buildSourceKey(entry.country, entry.name),
    country_id: country.id,
    name: entry.name.trim(),
    city: cleanOpt(entry.city),
    region: cleanOpt(entry.region),
    website_url: cleanOpt(entry.website),
    contact_email: cleanOpt(entry.contact_email),
    phone: cleanOpt(entry.phone),
    accepts_tunisian: entry.accepts_tunisian,
    how_to_apply: cleanOpt(entry.how_to_apply),
    language_requirement: cleanOpt(entry.language_requirement),
    teaching_languages: detectTeachingLanguages(entry.language_requirement, entry.doctorate_language_requirement, country.code),
    offers_doctorate: Boolean(entry.offers_doctorate || entry.degree_levels.some((l) => l.toLowerCase() === "doctorate")),
    doctorate_how_to_apply: cleanOpt(entry.doctorate_how_to_apply),
    doctorate_language_requirement: cleanOpt(entry.doctorate_language_requirement),
    required_documents: { doctorate: entry.required_documents_doctorate, licence: entry.required_documents_licence, master: entry.required_documents_master },
    source: sourceName,
    last_checked_at: DEFAULT_SOURCE_CHECKED_AT,
  };
}

const COMPARED_SCALAR_KEYS = [
  "country_id", "name", "city", "region", "website_url", "contact_email", "phone",
  "accepts_tunisian", "how_to_apply", "language_requirement", "offers_doctorate",
  "doctorate_how_to_apply", "doctorate_language_requirement",
] as const;

function isUnchanged(existing: ExistingUniv, payload: ReturnType<typeof buildPayload>, levelIds: string[], fieldIds: string[]): boolean {
  for (const k of COMPARED_SCALAR_KEYS) if ((existing[k] ?? null) !== (payload[k] ?? null)) return false;
  if (JSON.stringify([...existing.teaching_languages].sort()) !== JSON.stringify(payload.teaching_languages)) return false;
  if (normalizeDocsJson(existing.required_documents) !== normalizeDocsJson(payload.required_documents)) return false;
  return levelIds.every((id) => existing.levelIds.has(id)) && fieldIds.every((id) => existing.fieldIds.has(id));
}

function resolveRelations(entry: ImportUniversityEntry, ctx: ImportContext, unmappedSet: Set<string>) {
  const levelIds = [...new Set(entry.degree_levels.map((l) => ctx.levelByCode.get(l.trim().toLowerCase() === "doctorate" ? "doctorat" : l.trim().toLowerCase())).filter((x): x is string => Boolean(x)))];
  const fieldPairs: Array<{ studyFieldId: string; label: string }> = [];
  const seen = new Set<string>();
  for (const label of entry.specialties) {
    const fid = ctx.aliasToFieldId.get(label);
    if (!fid) { unmappedSet.add(label); continue; }
    if (!seen.has(fid)) { seen.add(fid); fieldPairs.push({ studyFieldId: fid, label }); }
  }
  return { levelIds, fieldPairs };
}

async function syncRelations(sb: SupabaseClient<Database>, universityId: string, levelIds: string[], fieldPairs: Array<{ studyFieldId: string; label: string }>, existing?: ExistingUniv) {
  const missingLevels = levelIds.filter((id) => !existing?.levelIds.has(id));
  const missingFields = fieldPairs.filter((p) => !existing?.fieldIds.has(p.studyFieldId));
  await Promise.all([
    missingLevels.length > 0 ? sb.from("university_levels").upsert(missingLevels.map((level_id) => ({ university_id: universityId, level_id })), { onConflict: "university_id,level_id", ignoreDuplicates: true }) : Promise.resolve(),
    missingFields.length > 0 ? sb.from("university_study_fields").upsert(missingFields.map((p) => ({ university_id: universityId, study_field_id: p.studyFieldId, source_label: p.label })), { onConflict: "university_id,study_field_id", ignoreDuplicates: true }) : Promise.resolve(),
  ]);
}

async function processOneEntry(opts: {
  sb: SupabaseClient<Database>; entry: ImportUniversityEntry; index: number; ctx: ImportContext;
  sourceName: string; dryRun?: boolean; unmappedSet: Set<string>;
}): Promise<{ outcome: "created" | "updated" | "unchanged"; problem?: ImportProblem }> {
  const country = opts.ctx.countryByName.get(opts.entry.country.trim().toLowerCase());
  if (!country) return { outcome: "unchanged", problem: { index: opts.index, name: opts.entry.name, country: opts.entry.country, reason: `Unknown country: ${opts.entry.country}` } };
  const payload = buildPayload(opts.entry, country, opts.sourceName);
  const { levelIds, fieldPairs } = resolveRelations(opts.entry, opts.ctx, opts.unmappedSet);
  const existing = opts.ctx.existingByKey.get(payload.source_key);

  if (existing && isUnchanged(existing, payload, levelIds, fieldPairs.map((p) => p.studyFieldId))) return { outcome: "unchanged" };
  if (opts.dryRun) return { outcome: existing ? "updated" : "created" };
  if (existing) {
    const { error } = await opts.sb.from("universities").update(payload).eq("id", existing.id);
    if (error) return { outcome: "unchanged", problem: { index: opts.index, name: opts.entry.name, country: opts.entry.country, reason: error.message } };
    await syncRelations(opts.sb, existing.id, levelIds, fieldPairs, existing);
    return { outcome: "updated" };
  }
  const { data: inserted, error } = await opts.sb.from("universities").insert({ ...payload, is_active: true }).select("id").single();
  if (error || !inserted) return { outcome: "unchanged", problem: { index: opts.index, name: opts.entry.name, country: opts.entry.country, reason: error?.message ?? "Insert failed" } };
  await syncRelations(opts.sb, inserted.id, levelIds, fieldPairs);
  return { outcome: "created" };
}

export async function runUniversityImport(opts: {
  supabase: SupabaseClient<Database>; rawJson: unknown; sourceName?: string; dryRun?: boolean;
}): Promise<UniversityImportSummary> {
  const sourceName = opts.sourceName ?? DEFAULT_SOURCE_NAME;
  const { entries, problems } = parseImportPayload(opts.rawJson);
  const ctx = await loadImportContext(opts.supabase);
  const unmappedSet = new Set<string>();
  const counts = { created: 0, updated: 0, unchanged: 0 };

  for (let start = 0; start < entries.length; start += 20) {
    const batch = entries.slice(start, start + 20);
    const results = await Promise.all(batch.map((entry, idx) => processOneEntry({ sb: opts.supabase, entry, index: start + idx, ctx, sourceName, dryRun: opts.dryRun, unmappedSet })));
    for (const res of results) {
      if (res.problem) problems.push(res.problem);
      else counts[res.outcome] += 1;
    }
  }
  return { totalParsed: entries.length, ...counts, unmappedSpecialties: [...unmappedSet].sort(), problems };
}
