import { z } from "zod";
import { routing } from "@/i18n/routing";
import { SUPPORTED_FEE_CURRENCIES } from "./fee-currency";
import { TEACHING_LANGUAGES } from "./importer";

const localeEnum = z.enum(routing.locales);
const optTrimmed = (max: number) =>
  z.string().trim().max(max).optional().or(z.literal(""));

export const universityFormSchema = z.object({
  universityId: z.string().uuid().optional(),
  kind: z.enum(["university", "school", "platform"]).default("university"),
  name: z.string().trim().min(2).max(200),
  countryId: z.string().uuid(),
  city: optTrimmed(120),
  region: optTrimmed(120),
  websiteUrl: optTrimmed(400),
  applicationUrl: optTrimmed(400),
  contactEmail: z.union([z.literal(""), z.string().trim().email().max(200)]).optional(),
  phone: optTrimmed(80),
  acceptsTunisian: z.boolean().default(true),
  offersDoctorate: z.boolean().default(false),
  howToApply: optTrimmed(4000),
  languageRequirement: optTrimmed(4000),
  doctorateHowToApply: optTrimmed(4000),
  doctorateLanguageRequirement: optTrimmed(4000),
  teachingLanguages: z.array(z.enum(TEACHING_LANGUAGES)).default([]),
  levelIds: z.array(z.string().uuid()).default([]),
  studyFieldIds: z.array(z.string().uuid()).default([]),
  emailDomainsText: optTrimmed(500),
  notes: optTrimmed(4000),
  isFree: z.boolean().optional(),
  defaultFeeAmount: z.number().int().nonnegative().nullable().optional(),
  feeCurrency: z.enum(SUPPORTED_FEE_CURRENCIES).nullable().optional(),
  requiredDocumentsList: z.array(z.string().trim().min(1).max(200)).max(30).optional(),
  draftPrograms: z.array(z.object({ name: z.string().trim().min(2).max(200), level: z.string().max(80).nullable().optional() })).max(20).optional(),
  locale: localeEnum,
});

export const toggleFavouriteSchema = z.object({
  universityId: z.string().uuid(),
  favourite: z.boolean(),
  locale: localeEnum,
});

export const reportUniversitySchema = z.object({
  universityId: z.string().uuid(),
  message: z.string().trim().min(3).max(1000),
  locale: localeEnum,
});

export const handleReportSchema = z.object({
  reportId: z.string().uuid(),
  status: z.enum(["fixed", "dismissed"]),
  locale: localeEnum,
});

export const setUniversityActiveSchema = z.object({
  universityId: z.string().uuid(),
  isActive: z.boolean(),
  locale: localeEnum,
});

export const mergeUniversitiesSchema = z
  .object({
    sourceId: z.string().uuid(),
    targetId: z.string().uuid(),
    locale: localeEnum,
  })
  .refine((v) => v.sourceId !== v.targetId, { message: "sameTarget" });

export const studyFieldSchema = z.object({
  id: z.string().uuid().optional(),
  code: z.string().trim().min(2).max(64).regex(/^[a-z0-9_]+$/),
  nameFr: z.string().trim().min(2).max(120),
  nameEn: z.string().trim().min(2).max(120),
  nameAr: z.string().trim().min(2).max(120),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  locale: localeEnum,
});

export const universityProgramSchema = z.object({
  universityId: z.string().uuid(),
  name: z.string().trim().min(2).max(200),
  studyFieldId: z.string().uuid().optional().or(z.literal("")),
  levelId: z.string().uuid().optional().or(z.literal("")),
  teachingLanguage: optTrimmed(60),
  url: optTrimmed(400),
  notes: optTrimmed(1000),
  locale: localeEnum,
});

export function normalizeUniversitySearchText(raw: string): string {
  return raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function parseRequiredDocumentsJson(raw: unknown): {
  licence: string[];
  master: string[];
  doctorate: string[];
} {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const toList = (val: unknown) =>
    Array.isArray(val) ? val.filter((x): x is string => typeof x === "string") : [];
  return {
    licence: toList(obj.licence),
    master: toList(obj.master),
    doctorate: toList(obj.doctorate),
  };
}

export type UniversityActionErrorKey =
  | "invalidInput"
  | "forbidden"
  | "notFound"
  | "duplicateCode"
  | "sameTarget"
  | "invalidJson"
  | "actionFailed";
