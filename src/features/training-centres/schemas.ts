import { z } from "zod";
import { routing } from "@/i18n/routing";
import { TRAINING_LANGUAGES, TRAINING_OWNERSHIP_VALUES, TRAINING_TRISTATE_VALUES } from "./helpers";

const optText = (max: number) => z.string().trim().max(max).optional().or(z.literal(""));
const safeOptUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => !v || /^https?:\/\//i.test(v), { message: "invalidUrl" })
  .optional()
  .or(z.literal(""));

export const trainingProgrammeFormSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(240),
  diplomaName: optText(200),
  studyFieldId: z.string().uuid().optional().or(z.literal("")),
  teachingLanguage: optText(120),
  tuitionText: optText(400),
  durationMonths: z.union([z.literal(""), z.coerce.number().positive().max(120)]).optional(),
  eqfLevel: z.union([z.literal(""), z.coerce.number().int().min(1).max(8)]).optional(),
  isApprenticeship: z.enum(["yes", "no", "unknown"]).default("unknown"),
  intakeMonthsText: optText(120),
  applicationDeadlineText: optText(200),
});

export const trainingCentreFormSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(220),
  nameEn: optText(220),
  countryId: z.string().uuid(),
  city: optText(120),
  region: optText(120),
  websiteUrl: safeOptUrl,
  contactEmail: z.union([z.literal(""), z.string().trim().email().max(200)]).optional(),
  phone: optText(80),
  ownership: z.union([z.literal(""), z.enum(TRAINING_OWNERSHIP_VALUES)]).optional(),
  studentVisa: z.enum(TRAINING_TRISTATE_VALUES).default("unclear"),
  acceptsNonEu: z.enum(TRAINING_TRISTATE_VALUES).default("unclear"),
  visaType: optText(200),
  visaNotes: optText(2000),
  stateRecognised: z.enum(["yes", "no", "unknown"]).default("unknown"),
  recognition: optText(400),
  accommodationHelp: z.enum(["yes", "no", "unknown"]).default("unknown"),
  minimumDiploma: optText(500),
  entranceSelection: optText(500),
  languageLevel: optText(500),
  ageRequirement: optText(200),
  teachingLanguages: z.array(z.enum(TRAINING_LANGUAGES)).default([]),
  studyFieldIds: z.array(z.string().uuid()).default([]),
  notes: optText(4000),
  sourceUrlsText: optText(2000),
  lastCheckedOn: z.string().trim().regex(/^$|^\d{4}-\d{2}-\d{2}$/).optional(),
  programmes: z.array(trainingProgrammeFormSchema).max(60).default([]),
  locale: z.enum(routing.locales),
});

export const setTrainingCentreActiveSchema = z.object({
  id: z.string().uuid(),
  isActive: z.boolean(),
  locale: z.enum(routing.locales),
});

export type TrainingCentreFormInput = z.infer<typeof trainingCentreFormSchema>;
export type TrainingProgrammeFormInput = z.infer<typeof trainingProgrammeFormSchema>;
