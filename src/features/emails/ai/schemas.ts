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

export const emailClassificationSchema = z.object({
  type: z.enum(EMAIL_AI_CATEGORIES),
  confidence: z.number().min(0).max(1),
  hasDoubt: z.boolean().default(false),
  summary: z.string().trim().min(1).max(600),
  urgency: z.enum(["high", "normal", "low"]).default("normal"),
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
});

export type EmailClassificationOutput = z.infer<typeof emailClassificationSchema>;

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
