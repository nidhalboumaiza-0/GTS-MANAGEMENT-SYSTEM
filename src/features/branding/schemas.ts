import { z } from "zod";
import { routing } from "@/i18n/routing";

const localeEnum = z.enum(routing.locales);
const hexColorSchema = z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "invalidColor");

export const updateBrandingSchema = z.object({
  name: z.string().trim().min(2, "nameRequired").max(120),
  saasName: z.string().trim().min(2, "nameRequired").max(80),
  primaryColor: hexColorSchema,
  defaultLocale: localeEnum,
  locale: localeEnum,
});

export const completeOnboardingSchema = z.object({
  agencyName: z.string().trim().min(2, "nameRequired").max(120),
  saasName: z.string().trim().min(2, "nameRequired").max(80),
  primaryColor: hexColorSchema,
  directorFullName: z.string().trim().min(2, "nameRequired").max(120),
  locale: localeEnum,
});

export const prepareLogoUploadSchema = z.object({
  ext: z.enum(["png", "jpg", "webp"]),
  mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
  size: z.number().int().positive().max(2 * 1024 * 1024),
  locale: localeEnum,
});

export const finalizeLogoUploadSchema = z.object({
  storagePath: z.string().trim().min(10).max(300),
  locale: localeEnum,
});

export type BrandingErrorKey = "invalidInput" | "invalidColor" | "nameRequired" | "storageError" | "actionFailed";
