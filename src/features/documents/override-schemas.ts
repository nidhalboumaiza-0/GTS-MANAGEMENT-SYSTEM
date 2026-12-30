import { z } from "zod";
import { routing } from "@/i18n/routing";

const localeEnum = z.enum(routing.locales);

export const addManualDocumentSchema = z.object({
  studentFileId: z.string().uuid(),
  documentTypeId: z.string().uuid(),
  isRequired: z.boolean(),
  needsTranslation: z.boolean(),
  note: z.string().trim().max(500).optional(),
  yearLabel: z.string().trim().max(40).optional(),
  locale: localeEnum,
});

export const updateDocumentSettingsSchema = z.object({
  studentDocumentId: z.string().uuid(),
  isRequired: z.boolean(),
  needsTranslation: z.boolean(),
  note: z.string().trim().max(500).optional(),
  locale: localeEnum,
});

export const setDocumentExcludedSchema = z
  .object({
    studentDocumentId: z.string().uuid(),
    excluded: z.boolean(),
    reason: z.string().trim().max(500).optional(),
    locale: localeEnum,
  })
  .superRefine((val, ctx) => {
    if (val.excluded && (!val.reason || val.reason.trim().length === 0)) {
      ctx.addIssue({
        code: "custom",
        path: ["reason"],
        message: "exclusionReasonRequired",
      });
    }
  });

export const deleteManualDocumentSchema = z.object({
  studentDocumentId: z.string().uuid(),
  locale: localeEnum,
});

export const createInlineDocumentTypeSchema = z.object({
  nameFr: z.string().trim().min(1).max(120),
  nameEn: z.string().trim().min(1).max(120),
  nameAr: z.string().trim().min(1).max(120),
  onePerYear: z.boolean().optional(),
  isSensitive: z.boolean().optional(),
  locale: localeEnum,
});
