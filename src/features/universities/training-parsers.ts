import { z } from "zod";
import type { TeachingLanguage } from "./importer";

export type TriState = "yes" | "no" | "unclear";
export type TrainingOwnership = "public" | "private" | "public_private";

export interface TrainingProblem {
  centre: string;
  country: string;
  reason: string;
}

const triStateRawSchema = z.union([z.boolean(), z.literal("unclear")]).nullish();

export const rawProgrammeSchema = z.object({
  name: z.string().trim().min(1),
  level: z.string().trim().nullish(),
  domain: z.string().trim().nullish(),
  duration_months: z.number().positive().nullish(),
  eqf_level: z.number().int().min(1).max(8).nullish(),
  apprenticeship: z.boolean().nullish(),
  intake_months: z.array(z.union([z.number(), z.string()])).nullish(),
  application_deadline: z.string().trim().nullish(),
  language_of_teaching: z.string().trim().nullish(),
  tuition_fee_per_year: z.string().trim().nullish(),
});

const rawCentreSchema = z.object({
  country: z.string().trim().min(2).max(4),
  name: z.string().trim().min(1),
  name_en: z.string().trim().nullish(),
  type: z.string().trim().nullish(),
  city: z.string().trim().nullish(),
  region: z.string().trim().nullish(),
  website: z.string().trim().nullish(),
  contact_email: z.string().trim().nullish(),
  phone: z.string().trim().nullish(),
  accepts_non_eu_students: triStateRawSchema,
  visa: z.object({ student_visa_possible: triStateRawSchema, visa_type: z.string().trim().nullish(), visa_notes: z.string().trim().nullish() }).nullish(),
  state_recognised: z.boolean().nullish(),
  recognition: z.string().trim().nullish(),
  accommodation_help: z.boolean().nullish(),
  admission_requirements: z.object({
    minimum_diploma: z.string().trim().nullish(),
    entrance_exam_or_interview: z.union([z.string().trim(), z.boolean()]).nullish(),
    language_level: z.string().trim().nullish(),
    language_level_required: z.string().trim().nullish(),
    age_limits: z.union([z.string(), z.number()]).nullish(),
  }).nullish(),
  domains: z.array(z.string().trim()).optional().default([]),
  sources: z.array(z.string().trim()).optional().default([]),
  last_checked: z.string().trim().nullish(),
  notes: z.string().trim().nullish(),
  programmes: z.array(rawProgrammeSchema).optional().default([]),
});

const rawFileSchema = z.object({ centres: z.array(z.unknown()) });

export interface NormalizedProgramme {
  sourceKey: string; name: string; diplomaName: string | null; domainLabel: string | null;
  durationMonths: number | null; eqfLevel: number | null; isApprenticeship: boolean | null;
  intakeMonths: number[] | null; applicationDeadlineText: string | null;
  teachingLanguageText: string | null; tuitionText: string | null;
}

export interface NormalizedCentre {
  sourceKey: string; countryCode: string; name: string; nameEn: string | null;
  ownership: TrainingOwnership | null; city: string | null; region: string | null;
  websiteUrl: string | null; contactEmail: string | null; phone: string | null;
  acceptsNonEu: TriState; acceptsTunisian: boolean; studentVisa: TriState;
  visaType: string | null; visaNotes: string | null; stateRecognised: boolean | null;
  recognition: string | null; accommodationHelp: boolean | null;
  minimumDiploma: string | null; entranceSelection: string | null;
  languageLevel: string | null; ageRequirement: string | null;
  domains: string[]; sourceUrls: string[]; lastCheckedOn: string | null;
  notes: string | null; teachingLanguages: TeachingLanguage[]; programmes: NormalizedProgramme[];
}

const MONTH_NAME_TO_NUM: Readonly<Record<string, number>> = {
  january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3, april: 4, apr: 4,
  may: 5, june: 6, jun: 6, july: 7, jul: 7, august: 8, aug: 8,
  september: 9, sep: 9, sept: 9, october: 10, oct: 10, november: 11, nov: 11, december: 12, dec: 12,
};

const LANG_PATTERNS: ReadonlyArray<{ lang: TeachingLanguage; regex: RegExp }> = [
  { lang: "french", regex: /\b(french|fran[cç]ais)\b/i },
  { lang: "english", regex: /\b(english|anglais)\b/i },
  { lang: "german", regex: /\b(german|deutsch|allemand)\b/i },
  { lang: "italian", regex: /\b(italian|italiano|italien)\b/i },
  { lang: "spanish", regex: /\b(spanish|espa[nñ]ol|castilian|espagnol)\b/i },
  { lang: "portuguese", regex: /\b(portuguese|portugu[eê]s|portugais)\b/i },
  { lang: "romanian", regex: /\b(romanian|rom[aâ]n[aă]|roumain)\b/i },
];

export const cleanOptText = (value?: string | null): string | null => value?.trim() || null;

export function normalizeTriState(value: boolean | "unclear" | null | undefined): TriState {
  if (value === true) return "yes";
  return value === false ? "no" : "unclear";
}

export function normalizeOwnership(raw?: string | null): TrainingOwnership | null {
  const val = raw?.trim().toLowerCase().replace(/-/g, "_");
  return val === "public" || val === "private" || val === "public_private" ? val : null;
}

export function normalizeEntranceSelection(raw: string | boolean | null | undefined): string | null {
  if (typeof raw === "boolean") return raw ? "yes" : "no";
  return cleanOptText(raw);
}

export function normalizeAgeLimit(raw: string | number | null | undefined): string | null {
  return raw === null || raw === undefined ? null : cleanOptText(String(raw));
}

function toMonthNumber(item: number | string): number | null {
  if (typeof item === "number") return Number.isInteger(item) && item >= 1 && item <= 12 ? item : null;
  const text = item.trim().toLowerCase();
  if (/^\d{1,2}$/.test(text)) {
    const num = Number.parseInt(text, 10);
    return num >= 1 && num <= 12 ? num : null;
  }
  return MONTH_NAME_TO_NUM[text] ?? null;
}

export function parseIntakeMonths(raw: ReadonlyArray<number | string> | null | undefined): number[] | null {
  if (!raw || raw.length === 0) return null;
  const nums = new Set(raw.map(toMonthNumber).filter((n): n is number => n !== null));
  return nums.size > 0 ? [...nums].sort((a, b) => a - b) : null;
}

export function detectLanguagesFromText(raw: string | null | undefined): TeachingLanguage[] {
  return raw ? LANG_PATTERNS.filter((p) => p.regex.test(raw)).map((p) => p.lang) : [];
}

export function detectCentreTeachingLanguages(programmes: ReadonlyArray<{ teachingLanguageText: string | null }>): TeachingLanguage[] {
  const langs = new Set<TeachingLanguage>();
  for (const p of programmes) for (const lang of detectLanguagesFromText(p.teachingLanguageText)) langs.add(lang);
  return [...langs].sort();
}

export const buildTrainingCenterSourceKey = (country: string, name: string): string =>
  `training::${country.trim().toUpperCase()}::${name.trim()}`;

const slugPart = (raw: string): string =>
  raw.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "programme";

export function assignProgrammeSourceKeys(programmes: ReadonlyArray<z.infer<typeof rawProgrammeSchema>>): NormalizedProgramme[] {
  const seenCounts = new Map<string, number>();
  return programmes.map((p) => {
    const base = `${slugPart(p.name)}::${slugPart(p.level ?? "")}`;
    const count = (seenCounts.get(base) ?? 0) + 1;
    seenCounts.set(base, count);
    return {
      sourceKey: count === 1 ? base : `${base}-${count}`,
      name: p.name,
      diplomaName: cleanOptText(p.level),
      domainLabel: cleanOptText(p.domain),
      durationMonths: p.duration_months ?? null,
      eqfLevel: p.eqf_level ?? null,
      isApprenticeship: p.apprenticeship ?? null,
      intakeMonths: parseIntakeMonths(p.intake_months),
      applicationDeadlineText: cleanOptText(p.application_deadline),
      teachingLanguageText: cleanOptText(p.language_of_teaching),
      tuitionText: cleanOptText(p.tuition_fee_per_year),
    };
  });
}

export function normalizeWebsiteHost(rawUrl: string | null | undefined): string | null {
  if (!rawUrl?.trim()) return null;
  try {
    const withProto = /^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`;
    return new URL(withProto).hostname.toLowerCase().replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

function toNormalizedCentre(c: z.infer<typeof rawCentreSchema>): NormalizedCentre {
  const acceptsNonEu = normalizeTriState(c.accepts_non_eu_students);
  const programmes = assignProgrammeSourceKeys(c.programmes);
  const ar = c.admission_requirements;
  return {
    sourceKey: buildTrainingCenterSourceKey(c.country, c.name),
    countryCode: c.country.trim().toLowerCase(),
    name: c.name, nameEn: cleanOptText(c.name_en), ownership: normalizeOwnership(c.type),
    city: cleanOptText(c.city), region: cleanOptText(c.region), websiteUrl: cleanOptText(c.website),
    contactEmail: cleanOptText(c.contact_email), phone: cleanOptText(c.phone),
    acceptsNonEu, acceptsTunisian: acceptsNonEu !== "no",
    studentVisa: normalizeTriState(c.visa?.student_visa_possible),
    visaType: cleanOptText(c.visa?.visa_type), visaNotes: cleanOptText(c.visa?.visa_notes),
    stateRecognised: c.state_recognised ?? null, recognition: cleanOptText(c.recognition),
    accommodationHelp: c.accommodation_help ?? null,
    minimumDiploma: cleanOptText(ar?.minimum_diploma),
    entranceSelection: normalizeEntranceSelection(ar?.entrance_exam_or_interview),
    languageLevel: cleanOptText(ar?.language_level) ?? cleanOptText(ar?.language_level_required),
    ageRequirement: normalizeAgeLimit(ar?.age_limits),
    domains: [...new Set(c.domains.map((d) => d.trim()).filter(Boolean))],
    sourceUrls: [...new Set(c.sources.map((s) => s.trim()).filter(Boolean))],
    lastCheckedOn: cleanOptText(c.last_checked), notes: cleanOptText(c.notes),
    teachingLanguages: detectCentreTeachingLanguages(programmes), programmes,
  };
}

export function parseTrainingImportPayload(rawJson: unknown): { centres: NormalizedCentre[]; problems: TrainingProblem[] } {
  const wrapper = rawFileSchema.safeParse(rawJson);
  if (!wrapper.success) return { centres: [], problems: [{ centre: "", country: "", reason: "Expected JSON object with centres array" }] };
  const centres: NormalizedCentre[] = [];
  const problems: TrainingProblem[] = [];
  for (let i = 0; i < wrapper.data.centres.length; i += 1) {
    const parsed = rawCentreSchema.safeParse(wrapper.data.centres[i]);
    if (parsed.success) { centres.push(toNormalizedCentre(parsed.data)); continue; }
    const raw = wrapper.data.centres[i] as Record<string, unknown> | null;
    problems.push({
      centre: typeof raw?.name === "string" ? raw.name : `#${i}`,
      country: typeof raw?.country === "string" ? raw.country : "",
      reason: parsed.error.issues.map((iss) => `${iss.path.join(".")}: ${iss.message}`).join("; "),
    });
  }
  return { centres, problems };
}
