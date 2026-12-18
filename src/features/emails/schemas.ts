import { z } from "zod";
import { routing } from "@/i18n/routing";

const localeSchema = z.enum(routing.locales);

export const toggleEmailReadSchema = z.object({
  emailId: z.string().uuid(),
  read: z.boolean(),
  locale: localeSchema.default(routing.defaultLocale),
});

export const assignEmailSchema = z.object({
  emailId: z.string().uuid(),
  studentId: z.string().uuid(),
  locale: localeSchema.default(routing.defaultLocale),
});

export const triggerSyncSchema = z.object({
  locale: localeSchema.default(routing.defaultLocale),
});

export const searchStudentsAssignSchema = z.object({
  query: z.string().trim().max(120).default(""),
});
