import { z } from "zod";
import { hasFlag } from "country-flag-icons";

const localeSchema = z.enum(["fr", "en", "ar"]);
const trimmedName = z.string().trim().min(1, "nameRequired").max(120, "nameTooLong");
const sortOrderSchema = z.coerce.number().int().min(0).max(9999);

export const addCountrySchema = z.object({
  code: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z]{2}$/, "invalidCountryCode")
    .refine((val) => hasFlag(val.toUpperCase()), "invalidCountryCode"),
  nameFr: trimmedName,
  nameEn: trimmedName,
  nameAr: trimmedName,
  sortOrder: sortOrderSchema,
  locale: localeSchema,
});

export const updateCountrySchema = z.object({
  id: z.string().uuid(),
  nameFr: trimmedName,
  nameEn: trimmedName,
  nameAr: trimmedName,
  sortOrder: sortOrderSchema,
  locale: localeSchema,
});

export const toggleConfigActiveSchema = z.object({
  id: z.string().uuid(),
  isActive: z.boolean(),
  locale: localeSchema,
});

export const reorderConfigSchema = z.object({
  id: z.string().uuid(),
  direction: z.enum(["up", "down"]),
  locale: localeSchema,
});

export const createCatalogItemSchema = z.object({
  nameFr: trimmedName,
  nameEn: trimmedName,
  nameAr: trimmedName,
  sortOrder: sortOrderSchema,
  locale: localeSchema,
});

export const updateCatalogItemSchema = z.object({
  id: z.string().uuid(),
  nameFr: trimmedName,
  nameEn: trimmedName,
  nameAr: trimmedName,
  sortOrder: sortOrderSchema,
  locale: localeSchema,
});

export const saveMatrixSchema = z.object({
  countryId: z.string().uuid(),
  levelId: z.string().uuid(),
  items: z.array(
    z.object({
      documentTypeId: z.string().uuid(),
      needsTranslation: z.boolean(),
    }),
  ),
  locale: localeSchema,
});

export const copyRequirementsSchema = z.object({
  sourceCountryId: z.string().uuid(),
  sourceLevelId: z.string().uuid().nullable(),
  mode: z.enum(["add", "replace"]),
  targets: z
    .array(
      z.object({
        countryId: z.string().uuid(),
        levelId: z.string().uuid().nullable(),
      }),
    )
    .min(1, "noTargetSelected"),
  locale: localeSchema,
});

export const updateSettingsSchema = z.object({
  summaryLanguage: localeSchema,
  passportExpiryWarningMonths: z.coerce.number().int().min(1).max(36),
  emailRetentionMonths: z.coerce.number().int().min(1).max(120),
  emailSyncStartDays: z.coerce.number().int().min(1).max(365),
  aiDailyLimitPerUser: z.coerce.number().int().min(1).max(1000),
  aiMonthlyBudgetUsd: z.coerce.number().min(0).max(10000),
  aiChatDailyLimitPerUser: z.coerce.number().int().min(1).max(500),
  aiChatMaxAnswerTokens: z.coerce.number().int().min(200).max(4000),
  aiChatMaxDraftTokens: z.coerce.number().int().min(300).max(6000),
  aiChatMemoryLimitTokens: z.coerce.number().int().min(8000).max(120000),
  catalogWebsiteCheckEnabled: z.boolean().default(false),
  studentPortalEnabled: z.boolean().default(false),
  studentPortalAllowFiles: z.boolean().default(false),
  studentPortalAllowPayments: z.boolean().default(false),
  studentPortalContactText: z.string().trim().max(500).default(""),
  locale: localeSchema,
});

export type AddCountryInput = z.infer<typeof addCountrySchema>;
export type UpdateCountryInput = z.infer<typeof updateCountrySchema>;
export type ToggleConfigActiveInput = z.infer<typeof toggleConfigActiveSchema>;
export type ReorderConfigInput = z.infer<typeof reorderConfigSchema>;
export type CreateCatalogItemInput = z.infer<typeof createCatalogItemSchema>;
export type UpdateCatalogItemInput = z.infer<typeof updateCatalogItemSchema>;
export type SaveMatrixInput = z.infer<typeof saveMatrixSchema>;
export type CopyRequirementsInput = z.infer<typeof copyRequirementsSchema>;
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
