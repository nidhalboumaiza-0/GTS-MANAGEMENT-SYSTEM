import { z } from "zod";

export const AI_AUTO_APPLY_THRESHOLD = 0.85;
export const AI_ESCALATE_CONFIDENCE_THRESHOLD = 0.6;
export const AI_MAX_ATTEMPTS = 3;
export const MAX_EMAIL_BODY_CHARS_FOR_AI = 6000;

export const EMAIL_AI_CATEGORIES = [
  "acceptance",
  "refusal",
  "documents_requested",
  "payment_requested",
  "interview_invitation",
  "visa_update",
  "refund",
  "deadline",
  "info",
  "other",
] as const;

export type EmailAiCategory = (typeof EMAIL_AI_CATEGORIES)[number];

export const REFUSAL_REASON_CATEGORIES = [
  "grades",
  "missing_documents",
  "language_level",
  "deadline_missed",
  "quota",
  "other",
] as const;

export type RefusalReasonCategory = (typeof REFUSAL_REASON_CATEGORIES)[number];

export const PROPOSED_CHANGE_KINDS = [
  "application_status",
  "task_documents",
  "task_payment",
  "task_deadline",
  "task_interview",
  "task_refund",
  "visa_note",
] as const;

export type ProposedChangeKind = (typeof PROPOSED_CHANGE_KINDS)[number];

export const proposedChangeSchema = z.object({
  kind: z.enum(PROPOSED_CHANGE_KINDS),
  applicationId: z.string().nullable().default(null),
  targetStatus: z.enum(["preparing", "submitted", "accepted", "refused", "withdrawn"]).nullable().default(null),
  title: z.string().max(400).nullable().default(null),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
  documentCodes: z.array(z.string().max(80)).max(25).default([]),
  amountMinor: z.number().int().nonnegative().nullable().default(null),
  currency: z.string().regex(/^[A-Z]{3}$/).nullable().default(null),
  note: z.string().max(500).nullable().default(null),
});

export type ProposedEmailChange = z.infer<typeof proposedChangeSchema>;

export const emailExtractedSchema = z.object({
  universityName: z.string().max(200).nullable().default(null),
  programName: z.string().max(200).nullable().default(null),
  amountMinor: z.number().int().nonnegative().nullable().default(null),
  currency: z.string().regex(/^[A-Z]{3}$/).nullable().default(null),
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
  documentsList: z.array(z.string().max(150)).max(25).default([]),
  referenceNumber: z.string().max(120).nullable().default(null),
});

export const catalogExtractionSchema = z.object({
  senderOffice: z.string().max(120).nullable().default(null),
  contactPersonName: z.string().max(160).nullable().default(null),
  contactRole: z.string().max(160).nullable().default(null),
  contactEmails: z.array(z.string().max(180)).max(5).default([]),
  contactPhones: z.array(z.string().max(60)).max(5).default([]),
  emailDomain: z.string().max(120).nullable().default(null),
  applicationUrl: z.string().max(300).nullable().default(null),
  deadlines: z.array(z.object({ label: z.string().max(150), date: z.string().max(40).nullable().default(null) })).max(5).default([]),
  feeAmountMinor: z.number().int().nonnegative().nullable().default(null),
  feeCurrency: z.string().regex(/^[A-Z]{3}$/).nullable().default(null),
  feeProgramName: z.string().max(200).nullable().default(null),
  feeIsStudentSpecific: z.boolean().default(false),
  requiredDocuments: z.array(z.string().max(160)).max(15).default([]),
  languageLevel: z.string().max(120).nullable().default(null),
  programs: z.array(z.string().max(160)).max(10).default([]),
  visaRules: z.object({
    visaType: z.string().max(80).nullable().default(null),
    summary: z.string().max(400).nullable().default(null),
    feeText: z.string().max(120).nullable().default(null),
    financialRequirement: z.string().max(250).nullable().default(null),
    requiredDocuments: z.array(z.string().max(160)).max(10).default([]),
  }).nullable().default(null),
});

export type CatalogExtractionOutput = z.infer<typeof catalogExtractionSchema>;

export const emailClassificationSchema = z.object({
  type: z.enum(EMAIL_AI_CATEGORIES),
  confidence: z.number().min(0).max(1),
  hasDoubt: z.boolean().default(false),
  summary: z.string().trim().min(1).max(600),
  urgency: z.enum(["high", "normal", "low"]).default("normal"),
  importance: z.number().int().min(1).max(5).default(3).optional(),
  importanceReason: z.string().max(240).nullable().default(null).optional(),
  refusalReasonCategory: z.enum(REFUSAL_REASON_CATEGORIES).nullable().default(null).optional(),
  refusalReason: z.string().max(300).nullable().default(null).optional(),
  language: z.string().max(12).nullable().default(null),
  extracted: emailExtractedSchema.default({
    universityName: null,
    programName: null,
    amountMinor: null,
    currency: null,
    deadline: null,
    documentsList: [],
    referenceNumber: null,
  }),
  proposedChanges: z.array(proposedChangeSchema).max(10).default([]),
  catalog: catalogExtractionSchema.nullable().optional(),
});

export type EmailClassificationOutput = z.infer<typeof emailClassificationSchema>;

export const AI_MATCH_AUTO_LINK_THRESHOLD = 0.9;

export const studentIdentifierExtractionSchema = z.object({
  fullNameLatin: z.string().max(160).nullable().default(null),
  fullNameArabic: z.string().max(160).nullable().default(null),
  dateOfBirth: z.string().max(32).nullable().default(null),
  universityName: z.string().max(200).nullable().default(null),
  programName: z.string().max(200).nullable().default(null),
  passportNumber: z.string().max(40).nullable().optional().default(null),
  referenceNumbers: z.array(z.string().max(80)).max(10).optional().default([]),
  appointmentNumber: z.string().max(80).nullable().optional().default(null),
  nationality: z.string().max(80).nullable().optional().default(null),
});

export type StudentIdentifierExtraction = z.infer<typeof studentIdentifierExtractionSchema>;

export const reviewDecisionSchema = z.object({
  emailId: z.string().uuid(),
  locale: z.enum(["fr", "en", "ar"]),
});

export const acceptProposedChangesSchema = reviewDecisionSchema.extend({
  changes: z.array(proposedChangeSchema).max(10),
});

export const dismissEmailCheckSchema = reviewDecisionSchema.extend({
  reason: z.string().trim().max(400).optional(),
});

export const undoEmailAiChangeSchema = z.object({
  changeId: z.string().uuid(),
  locale: z.enum(["fr", "en", "ar"]),
});

export const toggleStudentTaskSchema = z.object({
  taskId: z.string().uuid(),
  done: z.boolean(),
  locale: z.enum(["fr", "en", "ar"]),
});

export const createStudentTaskSchema = z.object({
  studentId: z.string().uuid(),
  title: z.string().trim().min(1).max(400),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  locale: z.enum(["fr", "en", "ar"]),
});
