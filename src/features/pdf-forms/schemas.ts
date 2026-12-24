import { z } from "zod";
import { FIXED_PDF_DATA_KEYS } from "./data-keys";

export const MAX_PDF_TEMPLATE_BYTES = 10 * 1024 * 1024;
export const MAX_PDF_TEMPLATE_PAGES = 20;

export const studentIdentityInputSchema = z.object({
  studentId: z.string().uuid(),
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  birthPlace: z.string().trim().max(160).nullable().optional(),
  birthCountry: z.string().trim().max(120).nullable().optional(),
  nationality: z.string().trim().max(120).nullable().optional(),
  sex: z.enum(["M", "F", "X"]).nullable().optional(),
  maritalStatus: z.enum(["single", "married", "divorced", "widowed", "other"]).nullable().optional(),
  fatherName: z.string().trim().max(160).nullable().optional(),
  motherName: z.string().trim().max(160).nullable().optional(),
  nationalIdNumber: z.string().trim().max(80).nullable().optional(),
  passportIssueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  passportIssuingAuthority: z.string().trim().max(160).nullable().optional(),
  aiConsentOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  locale: z.enum(["fr", "en", "ar"]),
});

export const passportExtractionSchema = z.object({
  firstName: z.string().max(120).nullable().default(null),
  lastName: z.string().max(120).nullable().default(null),
  birthDate: z.string().max(20).nullable().default(null),
  birthPlace: z.string().max(160).nullable().default(null),
  birthCountry: z.string().max(120).nullable().default(null),
  nationality: z.string().max(120).nullable().default(null),
  sex: z.enum(["M", "F", "X"]).nullable().default(null),
  passportNumber: z.string().max(60).nullable().default(null),
  passportIssueDate: z.string().max(20).nullable().default(null),
  passportExpiryDate: z.string().max(20).nullable().default(null),
  passportIssuingAuthority: z.string().max(160).nullable().default(null),
  nationalIdNumber: z.string().max(80).nullable().default(null),
  fatherName: z.string().max(160).nullable().default(null),
  motherName: z.string().max(160).nullable().default(null),
  mrzLine1: z.string().max(60).nullable().default(null),
  mrzLine2: z.string().max(60).nullable().default(null),
});

export const pdfFieldMappingBoxSchema = z.object({
  id: z.string().min(1).max(120),
  fieldName: z.string().min(1).max(200),
  label: z.string().max(240),
  fieldType: z.enum(["text", "checkbox", "radio", "dropdown", "option_list"]),
  page: z.number().int().min(0).max(MAX_PDF_TEMPLATE_PAGES - 1),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  width: z.number().min(0.005).max(1),
  height: z.number().min(0.005).max(1),
  fontSize: z.number().min(5).max(24).optional(),
  align: z.enum(["start", "center", "end"]).optional(),
  dataKey: z.enum(FIXED_PDF_DATA_KEYS).nullable(),
  dateFormat: z.enum(["DD/MM/YYYY", "YYYY-MM-DD", "DDMMYYYY", "DD", "MM", "YYYY"]).nullable().optional(),
  splitPart: z.enum(["full", "day", "month", "year", "char"]).nullable().optional(),
  charIndex: z.number().int().min(0).max(40).nullable().optional(),
  uppercase: z.boolean().optional(),
  maxLength: z.number().int().positive().max(500).nullable().optional(),
  options: z.array(z.string().max(160)).max(80).optional(),
  optionMap: z.record(z.string(), z.string()).optional(),
  studentToComplete: z.boolean().optional(),
});

export const aiFillableMapResponseSchema = z.object({
  mappings: z.array(z.object({
    fieldName: z.string().max(200),
    dataKey: z.enum(FIXED_PDF_DATA_KEYS).nullable().default(null),
    dateFormat: z.enum(["DD/MM/YYYY", "YYYY-MM-DD", "DDMMYYYY", "DD", "MM", "YYYY"]).nullable().default(null),
    splitPart: z.enum(["full", "day", "month", "year", "char"]).nullable().default(null),
    charIndex: z.number().int().min(0).max(40).nullable().default(null),
    uppercase: z.boolean().default(false),
    optionMap: z.record(z.string(), z.string()).default({}),
    studentToComplete: z.boolean().default(false),
  })).max(250),
});

export const aiFlatMapResponseSchema = z.object({
  boxes: z.array(z.object({
    label: z.string().max(200),
    page: z.number().int().min(0).max(MAX_PDF_TEMPLATE_PAGES - 1),
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    width: z.number().min(0.01).max(1),
    height: z.number().min(0.01).max(0.25),
    dataKey: z.enum(FIXED_PDF_DATA_KEYS).nullable().default(null),
    dateFormat: z.enum(["DD/MM/YYYY", "YYYY-MM-DD", "DDMMYYYY", "DD", "MM", "YYYY"]).nullable().default(null),
    uppercase: z.boolean().default(false),
    studentToComplete: z.boolean().default(false),
  })).max(120),
});
