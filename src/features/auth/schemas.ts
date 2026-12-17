import { z } from "zod";
import { routing } from "@/i18n/routing";

export const localeSchema = z.enum(routing.locales);

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
  locale: localeSchema,
});

export type LoginInput = z.infer<typeof loginSchema>;

export const changePasswordSchema = z
  .object({
    newPassword: z.string().min(8).max(128),
    confirmPassword: z.string().min(8).max(128),
    locale: localeSchema,
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "passwordMismatch",
  });

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
