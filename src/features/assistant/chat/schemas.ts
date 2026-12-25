import { z } from "zod";

export const MAX_CHAT_INPUT_CHARS = 4_000;
export const MAX_PINNED_FACTS = 25;

export const pinnedFactSchema = z.object({
  id: z.string().min(1).max(60),
  label: z.string().trim().min(1).max(80),
  value: z.string().trim().min(1).max(240),
  kind: z.enum(["student", "task", "decision", "date", "amount", "ref", "note"]).default("note"),
});

export const pinnedFactsArraySchema = z.array(pinnedFactSchema).max(MAX_PINNED_FACTS);

export const chatRequestSchema = z.object({
  threadId: z.string().uuid(),
  text: z.string().trim().min(1).max(MAX_CHAT_INPUT_CHARS),
  locale: z.enum(["fr", "en", "ar"]).default("fr"),
  studentId: z.string().uuid().nullable().optional(),
  retry: z.boolean().optional(),
  idempotencyKey: z.string().min(8).max(100).optional(),
});

export const createThreadSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  studentId: z.string().uuid().nullable().optional(),
  locale: z.enum(["fr", "en", "ar"]).default("fr"),
});

export const renameThreadSchema = z.object({
  threadId: z.string().uuid(),
  title: z.string().trim().min(1).max(120),
  locale: z.enum(["fr", "en", "ar"]).default("fr"),
});

export const threadIdSchema = z.object({
  threadId: z.string().uuid(),
  locale: z.enum(["fr", "en", "ar"]).default("fr"),
});

export const updatePinnedSchema = z.object({
  threadId: z.string().uuid(),
  pinned: pinnedFactsArraySchema,
  locale: z.enum(["fr", "en", "ar"]).default("fr"),
});

export const scopeGuardResultSchema = z.object({
  decision: z.enum(["agency", "greeting", "off_topic"]),
});

export const compactionProposalSchema = z.object({
  summary: z.string().max(8000),
  proposedPins: z.array(z.object({
    label: z.string().max(80),
    value: z.string().max(240),
    kind: z.enum(["student", "task", "decision", "date", "amount", "ref", "note"]).default("note"),
  })).max(12).default([]),
});
