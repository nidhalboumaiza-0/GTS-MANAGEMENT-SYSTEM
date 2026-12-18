import { z } from "zod";

const localeSchema = z.enum(["fr", "en", "ar"]);

export const revealCredentialSchema = z.object({
  studentId: z.string().uuid(),
  locale: localeSchema,
});

export const saveCredentialSchema = z.object({
  studentId: z.string().uuid(),
  email: z.string().trim().min(1, "emailRequired").max(160, "emailTooLong").email("invalidEmail"),
  password: z.string().min(1, "passwordRequired").max(200, "passwordTooLong"),
  locale: localeSchema,
});

export type CredentialActionErrorKey =
  | "invalidInput"
  | "forbidden"
  | "notFound"
  | "decryptFailed"
  | "actionFailed";
