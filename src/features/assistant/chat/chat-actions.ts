"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";
import { getOwnedChatThread, listLatestThreadMessages, listMessagesAfterSummary } from "./chat-queries";
import { compactChatThread } from "./compaction";
import { FIXED_ASSISTANT_SYSTEM_INSTRUCTIONS } from "./prompt-builder";
import { isSensitivePinnedFact } from "./redact-sensitive";
import { createThreadSchema, renameThreadSchema, threadIdSchema, updatePinnedSchema } from "./schemas";
import type { ChatCompactionResult, ChatMessageItem, ChatThreadSummary } from "./types";

const DEFAULT_THREAD_TITLE: Record<"fr" | "en" | "ar", string> = {
  fr: "Nouvelle conversation",
  en: "New conversation",
  ar: "محادثة جديدة",
};

export async function createChatThreadAction(raw: unknown): Promise<{ errorKey?: string; thread?: ChatThreadSummary }> {
  const parsed = createThreadSchema.safeParse(raw);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { data, error } = await session.supabase
    .from("chat_threads")
    .insert({ user_id: session.user.id, title: parsed.data.title ?? DEFAULT_THREAD_TITLE[parsed.data.locale], student_id: parsed.data.studentId ?? null })
    .select("id")
    .single();
  if (error || !data) return { errorKey: "saveFailed" };
  const thread = await getOwnedChatThread(session.supabase, session.user.id, data.id);
  revalidatePath(`/${parsed.data.locale}/assistant`);
  return thread ? { thread } : { errorKey: "saveFailed" };
}

export async function renameChatThreadAction(raw: unknown): Promise<{ errorKey?: string }> {
  const parsed = renameThreadSchema.safeParse(raw);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { data, error } = await session.supabase
    .from("chat_threads").update({ title: parsed.data.title })
    .eq("id", parsed.data.threadId).eq("user_id", session.user.id).select("id").maybeSingle();
  if (error) return { errorKey: "saveFailed" };
  return data ? {} : { errorKey: "forbidden" };
}

export async function deleteChatThreadAction(raw: unknown): Promise<{ errorKey?: string }> {
  const parsed = threadIdSchema.safeParse(raw);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { data, error } = await session.supabase
    .from("chat_threads").delete()
    .eq("id", parsed.data.threadId).eq("user_id", session.user.id).select("id").maybeSingle();
  if (error) return { errorKey: "deleteFailed" };
  if (!data) return { errorKey: "forbidden" };
  revalidatePath(`/${parsed.data.locale}/assistant`);
  return {};
}

const setStudentSchema = z.object({ threadId: z.string().uuid(), studentId: z.string().uuid().nullable(), locale: z.enum(["fr", "en", "ar"]).default("fr") });

export async function updateThreadStudentAction(raw: unknown): Promise<{ errorKey?: string }> {
  const parsed = setStudentSchema.safeParse(raw);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { data, error } = await session.supabase
    .from("chat_threads").update({ student_id: parsed.data.studentId })
    .eq("id", parsed.data.threadId).eq("user_id", session.user.id).select("id").maybeSingle();
  if (error) return { errorKey: "saveFailed" };
  return data ? {} : { errorKey: "forbidden" };
}

export async function updatePinnedFactsAction(raw: unknown): Promise<{ errorKey?: string; pinned?: ChatThreadSummary["pinned"] }> {
  const parsed = updatePinnedSchema.safeParse(raw);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const safePinned = parsed.data.pinned.filter((f) => !isSensitivePinnedFact(f));
  if (safePinned.length !== parsed.data.pinned.length) return { errorKey: "sensitivePinBlocked" };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { data, error } = await session.supabase
    .from("chat_threads")
    .update({ pinned: safePinned as unknown as Database["public"]["Tables"]["chat_threads"]["Update"]["pinned"] })
    .eq("id", parsed.data.threadId).eq("user_id", session.user.id).select("id").maybeSingle();
  if (error) return { errorKey: "saveFailed" };
  return data ? { pinned: safePinned } : { errorKey: "forbidden" };
}

export async function getThreadMessagesAction(raw: unknown): Promise<{ errorKey?: string; messages?: ChatMessageItem[]; hasMore?: boolean; thread?: ChatThreadSummary }> {
  const parsed = threadIdSchema.safeParse(raw);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const thread = await getOwnedChatThread(session.supabase, session.user.id, parsed.data.threadId);
  if (!thread) return { errorKey: "forbidden" };
  const page = await listLatestThreadMessages(session.supabase, thread.id, 60);
  return { thread, messages: page.messages, hasMore: page.hasMore };
}

const olderSchema = z.object({
  threadId: z.string().uuid(),
  beforeCreatedAt: z.string().min(10),
  beforeId: z.string().uuid(),
  locale: z.enum(["fr", "en", "ar"]).default("fr"),
});

export async function loadOlderMessagesAction(raw: unknown): Promise<{ errorKey?: string; messages?: ChatMessageItem[]; hasMore?: boolean }> {
  const parsed = olderSchema.safeParse(raw);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const thread = await getOwnedChatThread(session.supabase, session.user.id, parsed.data.threadId);
  if (!thread) return { errorKey: "forbidden" };
  const page = await listLatestThreadMessages(session.supabase, thread.id, 60, { createdAt: parsed.data.beforeCreatedAt, id: parsed.data.beforeId });
  return { messages: page.messages, hasMore: page.hasMore };
}

export async function compactThreadNowAction(raw: unknown): Promise<{ errorKey?: string; result?: ChatCompactionResult }> {
  const parsed = threadIdSchema.safeParse(raw);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const thread = await getOwnedChatThread(session.supabase, session.user.id, parsed.data.threadId);
  if (!thread) return { errorKey: "forbidden" };
  const unfolded = await listMessagesAfterSummary(session.supabase, thread.id, thread.summaryUntilMessageId);
  const result = await compactChatThread({
    admin: createAdminClient(), userId: session.user.id, threadId: thread.id,
    existingSummary: thread.summary, summaryUntilMessageId: thread.summaryUntilMessageId,
    pinned: thread.pinned, allMessages: unfolded,
    systemText: FIXED_ASSISTANT_SYSTEM_INSTRUCTIONS, toolCount: 18, supabaseForUsage: session.supabase,
  });
  return { result };
}
