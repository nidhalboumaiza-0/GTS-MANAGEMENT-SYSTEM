import { z } from "zod";

export const MAX_PASTED_TEXT_CHARS = 30_000;

export function sanitizeHttpUrl(raw: string | null | undefined): string | null {
  const s = raw?.trim();
  if (!s) return null;
  try {
    const u = new URL(s);
    if (u.protocol === "http:" || u.protocol === "https:") return u.toString();
    return null;
  } catch {
    return null;
  }
}

const fieldDraftSchema = <T extends z.ZodTypeAny>(schema: T) =>
  z.object({
    value: schema.nullable().default(null),
    quote: z.string().max(400).nullable().default(null),
  });

export const aiUniversityDraftSchema = z.object({
  name: fieldDraftSchema(z.string().max(200)),
  city: fieldDraftSchema(z.string().max(120)),
  countryName: fieldDraftSchema(z.string().max(120)),
  websiteUrl: fieldDraftSchema(z.string().max(400)),
  applicationUrl: fieldDraftSchema(z.string().max(400)),
  feeAmount: fieldDraftSchema(z.number().nonnegative()),
  feeCurrency: fieldDraftSchema(z.string().max(8)),
  howToApply: fieldDraftSchema(z.string().max(3000)),
  languageRequirement: fieldDraftSchema(z.string().max(1500)),
  requiredDocuments: z.array(z.string().max(200)).max(25).default([]),
  levels: z.array(z.string().max(80)).max(10).default([]),
  studyFields: z.array(z.string().max(120)).max(15).default([]),
  programs: z.array(z.object({ name: z.string().max(200), level: z.string().max(80).nullable().default(null), quote: z.string().max(300).nullable().default(null) })).max(20).default([]),
});

export type AiUniversityDraftRaw = z.infer<typeof aiUniversityDraftSchema>;

export interface UniversityDraftResult {
  name: { value: string | null; quote: string | null };
  city: { value: string | null; quote: string | null };
  countryId: string | null;
  countryName: { value: string | null; quote: string | null };
  websiteUrl: { value: string | null; quote: string | null };
  applicationUrl: { value: string | null; quote: string | null };
  feeAmount: { value: number | null; quote: string | null };
  feeCurrency: { value: string | null; quote: string | null };
  howToApply: { value: string | null; quote: string | null };
  languageRequirement: { value: string | null; quote: string | null };
  requiredDocuments: string[];
  levelIds: string[];
  matchedFieldIds: string[];
  unknownFields: string[];
  programs: Array<{ name: string; level: string | null; quote: string | null }>;
}

export const aiTranslationSchema = z.object({
  howToApply: z.string().max(5000).nullable().default(null),
  languageRequirement: z.string().max(2500).nullable().default(null),
  requiredDocuments: z.array(z.string().max(400)).max(30).default([]),
});

export function flattenRequiredDocuments(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.filter((x): x is string => typeof x === "string" && x.trim().length > 0);
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    return Array.from(new Set(["licence", "master", "doctorate"].flatMap((k) =>
      Array.isArray(obj[k]) ? obj[k].filter((x): x is string => typeof x === "string" && x.trim().length > 0) : [],
    )));
  }
  return [];
}

export type UniversityTranslationRecord = {
  id: string;
  universityId: string;
  locale: "fr" | "ar";
  sourceHash: string;
  howToApply: string | null;
  languageRequirement: string | null;
  requiredDocuments: string[];
  model: string | null;
  translatedAt: string;
  isOutOfDate: boolean;
};

export const extractRequestSchema = z.object({
  pastedText: z.string().trim().min(10).max(MAX_PASTED_TEXT_CHARS),
  locale: z.enum(["fr", "en", "ar"]).default("fr"),
});

export const translateRequestSchema = z.object({
  universityId: z.string().uuid(),
  targetLocale: z.enum(["fr", "ar"]),
  forceRefresh: z.boolean().optional(),
  locale: z.enum(["fr", "en", "ar"]).default("fr"),
});

export const duplicateCheckSchema = z.object({
  name: z.string().trim().min(2).max(200),
  countryId: z.string().uuid().optional().nullable(),
  websiteUrl: z.string().max(400).optional().nullable(),
  contactEmail: z.string().max(200).optional().nullable(),
  excludeId: z.string().uuid().optional().nullable(),
  locale: z.enum(["fr", "en", "ar"]).default("fr"),
});

export const dismissDomainSchema = z.object({
  domain: z.string().trim().min(3).max(200),
  locale: z.enum(["fr", "en", "ar"]).default("fr"),
});
