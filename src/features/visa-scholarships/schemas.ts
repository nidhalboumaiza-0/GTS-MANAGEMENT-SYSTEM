import { z } from "zod";
import { routing } from "@/i18n/routing";

const localeEnum = z.enum(routing.locales);

export const createVisaFileSchema = z.object({
  studentId: z.string().uuid(),
  visaTypeId: z.string().uuid(),
  locale: localeEnum,
});

export const createScholarshipFileSchema = z.object({
  studentId: z.string().uuid(),
  scholarshipId: z.string().uuid(),
  locale: localeEnum,
});

export const deleteStudentFileSchema = z.object({
  studentFileId: z.string().uuid(),
  studentId: z.string().uuid(),
  locale: localeEnum,
});

export const reportVisaScholarshipSchema = z.object({
  targetKind: z.enum(["visa", "scholarship"]),
  targetId: z.string().uuid(),
  message: z.string().trim().min(3).max(1000),
  locale: localeEnum,
});

export const ALLOWED_VISA_TYPE_LABELS: Readonly<Record<string, string>> = {
  long_stay_student: "long_stay_student",
  language_course: "language_course",
  doctorate: "doctorate",
};
