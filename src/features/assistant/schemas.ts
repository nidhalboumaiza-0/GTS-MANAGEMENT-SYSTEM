import { z } from "zod";
import { REPLY_TEMPLATE_LANGUAGES, STUDENT_NOTE_KINDS } from "./types";

export const aiNoteItemSchema = z.object({
  kind: z.enum(STUDENT_NOTE_KINDS),
  text: z.string().trim().min(1).max(320),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
  source_email_ids: z.array(z.string()).max(10).default([]),
});

export const aiNotesBuilderOutputSchema = z.object({
  items: z.array(aiNoteItemSchema).max(20).default([]),
});

export const saveStudentNoteItemSchema = z.object({
  studentId: z.string().uuid(),
  itemId: z.string().min(1).max(100).optional(),
  kind: z.enum(STUDENT_NOTE_KINDS),
  text: z.string().trim().min(1).max(320),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  locale: z.enum(["fr", "en", "ar"]),
});

export const deleteStudentNoteItemSchema = z.object({
  studentId: z.string().uuid(),
  itemId: z.string().min(1).max(100),
  locale: z.enum(["fr", "en", "ar"]),
});

export const rebuildStudentNotesSchema = z.object({
  studentId: z.string().uuid(),
  locale: z.enum(["fr", "en", "ar"]),
});

export const saveReplyTemplateSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(160),
  language: z.enum(REPLY_TEMPLATE_LANGUAGES),
  category: z.string().trim().min(1).max(80),
  subject: z.string().trim().max(240).default(""),
  body: z.string().trim().min(1).max(5000),
  locale: z.enum(["fr", "en", "ar"]),
});

export const toggleReplyTemplateSchema = z.object({
  id: z.string().uuid(),
  isActive: z.boolean(),
  locale: z.enum(["fr", "en", "ar"]),
});
