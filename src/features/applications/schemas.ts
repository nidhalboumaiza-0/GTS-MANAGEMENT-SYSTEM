import { z } from "zod";
import { routing } from "@/i18n/routing";
import { SUPPORTED_CURRENCIES } from "./currency";

const localeEnum = z.enum(routing.locales);
const isoDateSchema = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "invalidDate");
const optionalUuid = z.string().uuid().or(z.literal("")).optional().default("");
const currencySchema = z.enum(SUPPORTED_CURRENCIES);

export const APPLICATION_STATUSES = [
  "preparing",
  "submitted",
  "accepted",
  "refused",
  "withdrawn",
] as const;

export const FEE_RECEIPT_MAX_BYTES = 10 * 1024 * 1024;
export const FEE_RECEIPT_PATH_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/fees\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|jpe?g|png)$/i;

export const createApplicationSchema = z
  .object({
    studentId: z.string().uuid(),
    universityId: z.string().uuid("universityRequired"),
    programId: optionalUuid,
    platformId: optionalUuid,
    appliedOn: isoDateSchema,
    isFree: z.boolean(),
    expectedFeeAmount: z.number().int().min(0).nullable(),
    expectedFeeCurrency: currencySchema.nullable(),
    status: z.enum(APPLICATION_STATUSES).default("preparing"),
    note: z.string().trim().max(1500).optional().default(""),
    documentTypeIds: z.array(z.string().uuid()).default([]),
    acknowledgedVisaRisk: z.boolean().optional().default(false),
    locale: localeEnum,
  })
  .superRefine((v, ctx) => {
    if (!v.isFree && (v.expectedFeeAmount === null || !v.expectedFeeCurrency)) {
      ctx.addIssue({ code: "custom", path: ["expectedFeeAmount"], message: "invalidAmount" });
    }
  });

export const updateApplicationStatusSchema = z.object({
  applicationId: z.string().uuid(),
  status: z.enum(APPLICATION_STATUSES),
  locale: localeEnum,
});

export const confirmApplicationDecisionSchema = z.object({
  applicationId: z.string().uuid(),
  locale: localeEnum,
});

export const updateApplicationDocumentsSchema = z.object({
  applicationId: z.string().uuid(),
  documentTypeIds: z.array(z.string().uuid()),
  locale: localeEnum,
});

export const deleteApplicationSchema = z.object({
  applicationId: z.string().uuid(),
  locale: localeEnum,
});

export const createInlineUniversitySchema = z
  .object({
    name: z.string().trim().min(2, "nameRequired").max(200),
    kind: z.enum(["university", "school", "training_center"]).default("university"),
    countryId: z.string().uuid(),
    city: z.string().trim().max(120).optional().default(""),
    websiteUrl: z.string().trim().max(400).optional().default(""),
    applicationUrl: z.string().trim().max(400).optional().default(""),
    isFree: z.boolean().default(true),
    defaultFeeAmount: z.number().int().min(0).nullable().default(null),
    feeCurrency: currencySchema.nullable().default(null),
    levelIds: z.array(z.string().uuid()).default([]),
    studyFieldIds: z.array(z.string().uuid()).default([]),
    locale: localeEnum,
  })
  .superRefine((v, ctx) => {
    if (!v.isFree && (v.defaultFeeAmount === null || !v.feeCurrency)) {
      ctx.addIssue({ code: "custom", path: ["defaultFeeAmount"], message: "invalidAmount" });
    }
  });

export const createInlineProgramSchema = z
  .object({
    universityId: z.string().uuid(),
    name: z.string().trim().min(2, "nameRequired").max(200),
    levelId: optionalUuid,
    studyFieldId: optionalUuid,
    teachingLanguage: z.string().trim().max(60).optional().default(""),
    isFree: z.boolean().default(true),
    feeAmount: z.number().int().min(0).nullable().default(null),
    feeCurrency: currencySchema.nullable().default(null),
    locale: localeEnum,
  })
  .superRefine((v, ctx) => {
    if (!v.isFree && (v.feeAmount === null || !v.feeCurrency)) {
      ctx.addIssue({ code: "custom", path: ["feeAmount"], message: "invalidAmount" });
    }
  });

export const recordApplicationFeeSchema = z.object({
  applicationId: z.string().uuid(),
  amount: z.number().int().positive("invalidAmount"),
  currency: currencySchema,
  paidOn: isoDateSchema,
  locale: localeEnum,
});

export const prepareFeeReceiptUploadSchema = z.object({
  feeId: z.string().uuid(),
  ext: z.enum(["pdf", "jpg", "jpeg", "png"]),
  mimeType: z.enum(["application/pdf", "image/jpeg", "image/png"]),
  size: z.number().int().positive().max(FEE_RECEIPT_MAX_BYTES),
  locale: localeEnum,
});

export const finalizeFeeReceiptUploadSchema = z.object({
  feeId: z.string().uuid(),
  storagePath: z.string().regex(FEE_RECEIPT_PATH_REGEX),
  locale: localeEnum,
});

export const signedFeeReceiptSchema = z.object({
  feeId: z.string().uuid(),
  mode: z.enum(["preview", "download"]),
  locale: localeEnum,
});

export const recordStudentPaymentSchema = z.object({
  studentId: z.string().uuid(),
  amount: z.number().int().positive("invalidAmount"),
  currency: currencySchema,
  receivedOn: isoDateSchema,
  note: z.string().trim().max(500).optional().default(""),
  locale: localeEnum,
});

export const deleteStudentPaymentSchema = z.object({
  paymentId: z.string().uuid(),
  locale: localeEnum,
});

export type ApplicationActionErrorKey =
  | "invalidInput"
  | "forbidden"
  | "notFound"
  | "duplicateApplication"
  | "invalidAmount"
  | "universityRequired"
  | "visaRiskAckRequired"
  | "nameRequired"
  | "storageError"
  | "actionFailed";
