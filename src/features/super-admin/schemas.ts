import { z } from "zod";
import { routing } from "@/i18n/routing";

export const createDirectorSchema = z.object({
  email: z.string().trim().email("invalidEmail"),
  password: z.string().min(8, "passwordTooShort").max(200),
  locale: z.enum(routing.locales),
});

export type SuperAdminErrorKey = "invalidEmail" | "passwordTooShort" | "emailExists" | "actionFailed";
