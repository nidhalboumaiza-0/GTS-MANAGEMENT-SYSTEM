import { z } from "zod";
import { isValidStudentPhone } from "./phone-utils";

const localeSchema = z.enum(["fr", "en", "ar"]);
const optionalEmail = z
  .string()
  .trim()
  .max(160, "emailTooLong")
  .refine((v) => v === "" || z.string().email().safeParse(v).success, "invalidEmail");

const optionalIsoDate = z
  .string()
  .trim()
  .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "invalidDate");

const optionalUuid = z
  .string()
  .trim()
  .refine((v) => v === "" || z.string().uuid().safeParse(v).success, "invalidStudyField");

export const STUDY_PATH_VALUES = ["university", "training_center", "both"] as const;

export const studentFieldsSchema = z.object({
  firstName: z.string().trim().min(1, "firstNameRequired").max(100, "nameTooLong"),
  lastName: z.string().trim().min(1, "lastNameRequired").max(100, "nameTooLong"),
  nameAr: z.string().trim().max(140, "nameTooLong").optional().default(""),
  phone: z
    .string()
    .trim()
    .max(30, "invalidPhone")
    .refine((v) => isValidStudentPhone(v), "invalidPhone")
    .optional()
    .default(""),
  email: optionalEmail.optional().default(""),
  applicationEmail: optionalEmail.optional().default(""),
  address: z.string().trim().max(300, "addressTooLong").optional().default(""),
  passportNumber: z.string().trim().max(50, "passportTooLong").optional().default(""),
  passportExpiry: optionalIsoDate.optional().default(""),
  countryId: z.string().uuid("countryRequired"),
  studyPath: z.enum(STUDY_PATH_VALUES).default("university"),
  levelId: z.string().uuid("levelRequired"),
  desiredStudyFieldId: optionalUuid.optional().default(""),
  registeredOn: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "invalidDate"),
  assignedTo: z.string().uuid().optional(),
  note: z.string().trim().max(2000, "noteTooLong").optional().default(""),
  locale: localeSchema,
});

export const updateStudentSchema = studentFieldsSchema.extend({
  studentId: z.string().uuid(),
});

export const checkDuplicatesSchema = z.object({
  excludeStudentId: z.string().uuid().nullable().optional(),
  email: z.string().trim().optional().default(""),
  applicationEmail: z.string().trim().optional().default(""),
  phone: z.string().trim().optional().default(""),
  passportNumber: z.string().trim().optional().default(""),
  firstName: z.string().trim().optional().default(""),
  lastName: z.string().trim().optional().default(""),
  nameAr: z.string().trim().optional().default(""),
  locale: localeSchema,
});

export const reassignStudentsSchema = z.object({
  studentIds: z.array(z.string().uuid()).min(1, "selectStudents"),
  assignedTo: z.string().uuid("staffRequired"),
  locale: localeSchema,
});

export const setArchiveStudentSchema = z.object({
  studentId: z.string().uuid(),
  archived: z.boolean(),
  locale: localeSchema,
});

export const deleteStudentSchema = z.object({
  studentId: z.string().uuid(),
  confirmText: z.string().trim().min(1, "confirmNameMismatch"),
  locale: localeSchema,
});

export type CreateStudentInput = z.infer<typeof studentFieldsSchema>;
export type UpdateStudentInput = z.infer<typeof updateStudentSchema>;
export type CheckDuplicatesInput = z.infer<typeof checkDuplicatesSchema>;
export type ReassignStudentsInput = z.infer<typeof reassignStudentsSchema>;
export type SetArchiveStudentInput = z.infer<typeof setArchiveStudentSchema>;
export type DeleteStudentInput = z.infer<typeof deleteStudentSchema>;
