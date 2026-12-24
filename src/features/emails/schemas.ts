import { z } from "zod";
import { routing } from "@/i18n/routing";
import { STUDENT_MAIL_FILTERS } from "./types";

const localeSchema = z.enum(routing.locales);

/** Upper bound of one batch: PostgREST puts the ids of an `in` filter in the URL. */
export const MAX_READ_BATCH = 200;

export const setEmailsReadSchema = z.object({
  emailIds: z.array(z.string().uuid()).min(1).max(MAX_READ_BATCH),
  read: z.boolean(),
  locale: localeSchema.default(routing.defaultLocale),
});

export const markStudentEmailsReadSchema = z.object({
  studentId: z.string().uuid(),
  locale: localeSchema.default(routing.defaultLocale),
});

export const loadStudentEmailsSchema = z.object({
  studentId: z.string().uuid(),
  filter: z.enum(STUDENT_MAIL_FILTERS).default("all"),
  page: z.number().int().min(1).max(1000).default(1),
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
