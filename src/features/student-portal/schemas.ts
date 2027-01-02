import { z } from "zod";
import { routing } from "@/i18n/routing";

const localeEnum = z.enum(routing.locales);

export const PORTAL_PASSWORD_MIN_LENGTH = 12;

export const portalLoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(200),
  locale: localeEnum,
});

export const portalChangePasswordSchema = z
  .object({
    password: z.string().min(PORTAL_PASSWORD_MIN_LENGTH).max(200),
    confirmPassword: z.string().min(PORTAL_PASSWORD_MIN_LENGTH).max(200),
    locale: localeEnum,
  })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"] });

export const managePortalAccountSchema = z.object({
  studentId: z.string().uuid(),
  locale: localeEnum,
});

export const createPortalAccountSchema = z.object({
  studentId: z.string().uuid(),
  email: z.string().trim().email(),
  locale: localeEnum,
});

export const togglePortalAccountSchema = z.object({
  studentId: z.string().uuid(),
  active: z.boolean(),
  locale: localeEnum,
});

// Strict key-allowlist schemas matching Stage 7 zero-trust contract (no extra keys allowed!)
export const portalSessionResponseSchema = z
  .object({
    firstName: z.string(),
    mustChangePassword: z.boolean(),
    allowFiles: z.boolean(),
    allowPayments: z.boolean(),
    agencyContactText: z.string(),
  })
  .strict();

export const portalMissingDocSchema = z
  .object({
    code: z.string(),
    nameFr: z.string(),
    nameEn: z.string(),
    nameAr: z.string(),
    status: z.enum(["missing", "rejected"]),
    fileKind: z.string(),
    rejectionReason: z.string().nullable(),
  })
  .strict();

export const portalHomeResponseSchema = z
  .object({
    firstName: z.string(),
    countryCode: z.string(),
    countryNameFr: z.string(),
    countryNameEn: z.string(),
    countryNameAr: z.string(),
    levelCode: z.string(),
    levelNameFr: z.string(),
    levelNameEn: z.string(),
    levelNameAr: z.string(),
    studyPath: z.enum(["university", "training_center", "both"]).default("university"),
    fileStatus: z.string(),
    progress: z
      .object({
        dossierDone: z.boolean(),
        applicationsStarted: z.boolean(),
        responseReceived: z.boolean(),
        visaStarted: z.boolean(),
      })
      .strict(),
    missingDocs: z.array(portalMissingDocSchema),
    agencyContactText: z.string(),
  })
  .strict();

export const portalFileItemSchema = z
  .object({
    id: z.string().uuid(),
    kind: z.string(),
    originalName: z.string().nullable(),
    mimeType: z.string(),
    size: z.number(),
    uploadedByStudent: z.boolean().default(false),
    createdAt: z.string(),
  })
  .strict();

export const portalDocumentsResponseSchema = z
  .object({
    allowFiles: z.boolean(),
    documents: z.array(
      z
        .object({
          id: z.string().uuid(),
          code: z.string(),
          nameFr: z.string(),
          nameEn: z.string(),
          nameAr: z.string(),
          fileKind: z.string(),
          status: z.string(),
          isRequired: z.boolean(),
          needsTranslation: z.boolean(),
          yearLabel: z.string().nullable(),
          canUpload: z.boolean().default(false),
          rejectionReason: z.string().nullable(),
          files: z.array(portalFileItemSchema),
        })
        .strict(),
    ),
  })
  .strict();

export const portalApplicationsResponseSchema = z
  .object({
    applications: z.array(
      z
        .object({
          universityName: z.string(),
          institutionKind: z.enum(["university", "training_center"]).default("university"),
          city: z.string().nullable(),
          countryCode: z.string(),
          programName: z.string().nullable(),
          appliedOn: z.string(),
          status: z.string(),
          awaitingAgencyConfirmation: z.boolean(),
        })
        .strict(),
    ),
  })
  .strict();

export const portalVisaResponseSchema = z
  .object({
    visaFiles: z.array(
      z
        .object({
          countryCode: z.string(),
          countryNameFr: z.string(),
          countryNameEn: z.string(),
          countryNameAr: z.string(),
          visaName: z.string(),
          fees: z.string().nullable(),
          processingTime: z.string().nullable(),
          steps: z.string().nullable(),
          verified: z.boolean(),
          documents: z.array(
            z
              .object({
                nameFr: z.string(),
                nameEn: z.string(),
                nameAr: z.string(),
                status: z.string(),
                needsTranslation: z.boolean(),
              })
              .strict(),
          ),
        })
        .strict(),
    ),
  })
  .strict();

export const portalProfileResponseSchema = z
  .object({
    firstName: z.string(),
    lastName: z.string(),
    nameAr: z.string().nullable(),
    email: z.string().nullable(),
    phone: z.string().nullable(),
    address: z.string().nullable(),
    countryCode: z.string(),
    countryNameFr: z.string(),
    countryNameEn: z.string(),
    countryNameAr: z.string(),
    levelCode: z.string(),
    levelNameFr: z.string(),
    levelNameEn: z.string(),
    levelNameAr: z.string(),
    studyPath: z.enum(["university", "training_center", "both"]).default("university"),
    passportLast3: z.string().nullable(),
    passportExpiry: z.string().nullable(),
    agencyContactText: z.string(),
  })
  .strict();

export const portalPaymentsResponseSchema = z
  .object({
    allowPayments: z.boolean(),
    balances: z.array(
      z
        .object({
          currency: z.string(),
          totalPaid: z.number(),
          totalReceived: z.number(),
          balanceOwed: z.number(),
        })
        .strict(),
    ),
    fees: z.array(
      z
        .object({
          universityName: z.string(),
          amount: z.number(),
          currency: z.string(),
          paidOn: z.string(),
        })
        .strict(),
    ),
    payments: z.array(
      z
        .object({
          amount: z.number(),
          currency: z.string(),
          receivedOn: z.string(),
        })
        .strict(),
    ),
  })
  .strict();
