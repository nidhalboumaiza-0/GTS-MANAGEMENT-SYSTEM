import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { pinnedFactsArraySchema } from "./schemas";
import type { ChatMessageItem, ChatSourceLink, ChatStructuredCard, ChatThreadSummary, ChatToolTraceItem, PinnedFact } from "./types";

function parsePinned(raw: unknown): PinnedFact[] {
  const res = pinnedFactsArraySchema.safeParse(raw);
  return res.success ? res.data : [];
}

function mapThreadRow(row: {
  id: string; title: string; student_id: string | null; summary: string | null;
  summary_until_message_id: string | null; pinned: unknown; context_tokens: number;
  last_compacted_at: string | null; is_compacting: boolean; updated_at: string; created_at: string;
  students?: unknown;
}): ChatThreadSummary {
  const stu = row.students as { first_name?: string; last_name?: string } | null | undefined;
  return {
    id: row.id, title: row.title, studentId: row.student_id,
    studentName: stu ? `${stu.first_name ?? ""} ${stu.last_name ?? ""}`.trim() || null : null,
    summary: row.summary, summaryUntilMessageId: row.summary_until_message_id,
    pinned: parsePinned(row.pinned), contextTokens: row.context_tokens ?? 0,
    lastCompactedAt: row.last_compacted_at, isCompacting: Boolean(row.is_compacting),
    updatedAt: row.updated_at, createdAt: row.created_at,
  };
}

export function mapMessageRow(row: {
  id: string; thread_id: string; role: string; content: string;
  tool_calls: unknown; sources: unknown; card_data: unknown; is_interrupted: boolean; created_at: string;
}): ChatMessageItem {
  return {
    id: row.id, threadId: row.thread_id,
    role: row.role === "user" || row.role === "system" ? row.role : "assistant",
    content: row.content,
    toolCalls: Array.isArray(row.tool_calls) ? (row.tool_calls as ChatToolTraceItem[]) : [],
    sources: Array.isArray(row.sources) ? (row.sources as ChatSourceLink[]) : [],
    cardData: Array.isArray(row.card_data) ? (row.card_data as ChatStructuredCard[]) : null,
    isInterrupted: Boolean(row.is_interrupted),
    createdAt: row.created_at,
  };
}

export async function listUserChatThreads(
  supabase: SupabaseClient<Database>,
  userId: string,
  search?: string,
  limit = 40,
): Promise<ChatThreadSummary[]> {
  let q = supabase
    .from("chat_threads")
    .select("id, title, student_id, summary, summary_until_message_id, pinned, context_tokens, last_compacted_at, is_compacting, updated_at, created_at, students(first_name, last_name)")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(Math.min(100, Math.max(1, limit)));
  const term = search?.trim();
  if (term) q = q.ilike("title", `%${term}%`);
  const { data } = await q;
  return (data ?? []).map(mapThreadRow);
}

export async function getOwnedChatThread(
  supabase: SupabaseClient<Database>,
  userId: string,
  threadId: string,
): Promise<ChatThreadSummary | null> {
  const { data } = await supabase
    .from("chat_threads")
    .select("id, title, student_id, summary, summary_until_message_id, pinned, context_tokens, last_compacted_at, is_compacting, updated_at, created_at, students(first_name, last_name)")
    .eq("id", threadId)
    .eq("user_id", userId)
    .maybeSingle();
  return data ? mapThreadRow(data) : null;
}

export async function listThreadMessagesPaginated(
  supabase: SupabaseClient<Database>,
  threadId: string,
  limit = 100,
): Promise<ChatMessageItem[]> {
  const { data } = await supabase
    .from("chat_messages")
    .select("id, thread_id, role, content, tool_calls, sources, card_data, is_interrupted, created_at")
    .eq("thread_id", threadId)
    .order("created_at", { ascending: true })
    .limit(Math.min(200, Math.max(1, limit)));
  return (data ?? []).map(mapMessageRow);
}
