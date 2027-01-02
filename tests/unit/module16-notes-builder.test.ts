import { MockLanguageModelV4 } from "ai/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc: () => Promise.resolve({ data: "usage-1", error: null }),
  }),
}));

import {
  buildStudentNotes,
  mergeNotesPreservingHuman,
  rebuildNotesForStudents,
} from "@/features/assistant/notes-builder";
import { listEmailsTool } from "@/features/assistant/tools/email-catalog-tools";
import { ASSISTANT_TOOL_REGISTRY } from "@/features/assistant/tools/registry";
import type { StudentNoteItem } from "@/features/assistant/types";
import type { Database } from "@/lib/supabase/database.types";

const VALID_NOTES_JSON = JSON.stringify({
  items: [{ kind: "pending_action", text: "Envoyer relevé", due_date: "2027-01-10", source_email_ids: ["e-1"] }],
});

function makeFakeModel(modelId = "fake/notes", fail = false) {
  let calls = 0;
  const model = new MockLanguageModelV4({
    provider: "anthropic-fake",
    modelId,
    doGenerate: async () => {
      calls += 1;
      if (fail) throw new Error("Simulated AI failure");
      return {
        content: [{ type: "text", text: VALID_NOTES_JSON }],
        finishReason: { unified: "stop", raw: "end_turn" },
        usage: {
          inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
          outputTokens: { total: 10, text: 10, reasoning: 0 },
        },
        warnings: [],
      };
    },
  });
  return { model, getCalls: () => calls };
}

function makeFakeAdmin(state: {
  notesRow: Record<string, unknown> | null;
  emails: Array<Record<string, unknown>>;
  rpcCalls: Array<{ fn: string; args: Record<string, unknown> }>;
  upserts: Array<Record<string, unknown>>;
}) {
  const mkChain = (rows: unknown, maybeSingleVal: unknown = null) => ({
    select: () => mkChain(rows, maybeSingleVal),
    eq: () => mkChain(rows, maybeSingleVal),
    is: () => mkChain(rows, maybeSingleVal),
    gte: () => mkChain(rows, maybeSingleVal),
    order: () => mkChain(rows, maybeSingleVal),
    limit: () => Promise.resolve({ data: rows, error: null }),
    maybeSingle: () => Promise.resolve({ data: maybeSingleVal, error: null }),
    single: () => Promise.resolve({ data: maybeSingleVal, error: null }),
    insert: () => Promise.resolve({ error: null }),
    upsert: (payload: Record<string, unknown>) => {
      state.upserts.push(payload);
      return Promise.resolve({ error: null });
    },
  });
  return {
    from: (table: string) => {
      if (table === "student_notes") return mkChain([], state.notesRow);
      if (table === "emails") return mkChain(state.emails);
      return mkChain([]);
    },
    rpc: (fn: string, args: Record<string, unknown>) => {
      state.rpcCalls.push({ fn, args });
      if (fn === "save_student_notes_ai_merge") return Promise.resolve({ data: 2, error: null });
      if (fn === "record_ai_usage") return Promise.resolve({ data: "usage-1", error: null });
      if (fn === "get_ai_monthly_spend_summary") return Promise.resolve({ data: [{ spent_usd: 0, calls_count: 0 }], error: null });
      return Promise.resolve({ data: null, error: null });
    },
  } as unknown as SupabaseClient<Database>;
}

describe("Module 16: assistant memory notes builder & tool registry", () => {
  it("preserves human-edited items and keeps only valid source_email_ids on AI items", () => {
    const existing: StudentNoteItem[] = [
      { id: "human-1", kind: "fact", text: "Note humaine", due_date: null, source_email_ids: [], edited_by_human: true, edited_by: "user-1", updated_at: "2026-12-20T00:00:00Z" },
      { id: "ai-old", kind: "pending_action", text: "Ancienne note IA", due_date: null, source_email_ids: ["e-1"], edited_by_human: false, edited_by: null, updated_at: "2026-12-19T00:00:00Z" },
    ];
    const merged = mergeNotesPreservingHuman(
      existing,
      [{ kind: "pending_action", text: "Envoyer relevé de notes", due_date: "2027-01-10", source_email_ids: ["e-1", "invented-id"] }],
      new Set(["e-1"]),
    );
    expect(merged).toHaveLength(2);
    expect(merged.find((i) => i.id === "human-1")?.edited_by_human).toBe(true);
    expect(merged.find((i) => !i.edited_by_human)?.source_email_ids).toEqual(["e-1"]);

    // 40-item limit MUST only cut AI items, never human items
    const manyHuman: StudentNoteItem[] = Array.from({ length: 42 }, (_, idx) => ({
      id: `h-${idx}`, kind: "fact", text: `Human ${idx}`, due_date: null, source_email_ids: [], edited_by_human: true, edited_by: "u1", updated_at: "2026-12-20T00:00:00Z",
    }));
    const capped = mergeNotesPreservingHuman(
      manyHuman,
      [{ kind: "pending_action", text: "Extra AI", due_date: null, source_email_ids: ["e-1"] }],
      new Set(["e-1"]),
    );
    expect(capped).toHaveLength(42);
    expect(capped.every((i) => i.edited_by_human)).toBe(true);
  });

  it("makes one call per student, respects retry cap, and resets retries when new/late-linked email arrives", async () => {
    const state = {
      notesRow: { items: [], last_built_at: "2026-12-20T10:00:00Z", last_email_received_at: "2026-12-20T09:00:00Z", last_email_activity_at: "2026-12-20T10:00:00Z", build_attempts: 3 },
      emails: [{ id: "e-old-late", category: "acceptance", importance: 4, summary: "Old email linked late", deadline: null, received_at: "2026-12-10T09:00:00Z", ai_processed_at: "2026-12-21T12:00:00Z", updated_at: "2026-12-21T12:00:00Z", extracted: null }],
      rpcCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
      upserts: [] as Array<Record<string, unknown>>,
    };
    const fake = makeFakeModel();
    const admin = makeFakeAdmin(state);

    const res = await buildStudentNotes({ admin, studentId: "stu-1", fastModelOverride: fake.model, skipBudgetCheck: true });
    expect(res.error).toBeUndefined();
    expect(res.status).toBe("updated");
    expect(fake.getCalls()).toBe(1);
    expect(state.rpcCalls.some((c) => c.fn === "save_student_notes_ai_merge")).toBe(true);

    // Deduplicates student IDs: only 1 AI call for ["stu-1", "stu-1"]
    const fake2 = makeFakeModel();
    await rebuildNotesForStudents({ admin, studentIds: ["stu-1", "stu-1"], fastModelOverride: fake2.model });
    expect(fake2.getCalls()).toBe(1);

    // 3 failures with no new activity skips (retry cap)
    const capState = {
      ...state,
      notesRow: { items: [], last_built_at: "2026-12-22T00:00:00Z", last_email_received_at: "2026-12-10T09:00:00Z", last_email_activity_at: "2026-12-22T00:00:00Z", build_attempts: 3 },
      rpcCalls: [],
      upserts: [],
    };
    const fakeCap = makeFakeModel();
    const skipped = await buildStudentNotes({ admin: makeFakeAdmin(capState), studentId: "stu-1", fastModelOverride: fakeCap.model, skipBudgetCheck: true });
    expect(skipped.status).toBe("skipped");
    expect(fakeCap.getCalls()).toBe(0);
  });

  it("handles build failures by incrementing attempts, and tools return { error } on DB failure", async () => {
    const errState = {
      notesRow: { items: [{ id: "h-keep", kind: "fact", text: "Keep", due_date: null, source_email_ids: [], edited_by_human: true, edited_by: "u1", updated_at: "2026-12-20T00:00:00Z" }], last_built_at: "2026-12-01T00:00:00Z", last_email_received_at: null, last_email_activity_at: "2026-12-01T00:00:00Z", last_failed_activity_at: null, build_attempts: 0 },
      emails: [{ id: "e-1", category: "info", importance: 3, summary: "Hi", deadline: null, received_at: "2026-12-20T09:00:00Z", ai_processed_at: "2026-12-20T09:05:00Z", updated_at: "2026-12-20T09:05:00Z", extracted: null }],
      rpcCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
      upserts: [] as Array<Record<string, unknown>>,
    };
    const fakeFail = makeFakeModel("fake/fail", true);
    const out = await buildStudentNotes({ admin: makeFakeAdmin(errState), studentId: "stu-1", fastModelOverride: fakeFail.model, skipBudgetCheck: true });
    expect(out.status).toBe("failed");
    expect(errState.upserts).toHaveLength(0);
    const failRpc = errState.rpcCalls.find((c) => c.fn === "record_student_notes_failure");
    expect(failRpc?.args.p_attempts).toBe(1);
    expect(failRpc?.args.p_failed_activity_at).toBe("2026-12-20T09:05:00Z");

    // 3 failures on the SAME activity hit the retry cap and skip instead of resetting to 0
    const cappedFailState = {
      ...errState,
      notesRow: { ...errState.notesRow, build_attempts: 3, last_failed_activity_at: "2026-12-20T09:05:00Z" },
      rpcCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
    };
    const fakeSkip = makeFakeModel();
    const skippedSame = await buildStudentNotes({ admin: makeFakeAdmin(cappedFailState), studentId: "stu-1", fastModelOverride: fakeSkip.model, skipBudgetCheck: true });
    expect(skippedSame.status).toBe("skipped");
    expect(fakeSkip.getCalls()).toBe(0);

    // Budget pause stops build cleanly with status "paused_budget"
    const baseFake = makeFakeAdmin(errState);
    const pausedAdmin = {
      from: (table: string) => {
        if (table === "student_notes") return makeFakeAdmin({ ...errState, notesRow: null }).from("student_notes");
        if (table === "emails") return baseFake.from("emails");
        if (table === "app_settings") return { select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: { value: 1 }, error: null }) }) }) };
        return baseFake.from(table as keyof Database["public"]["Tables"]);
      },
      rpc: (fn: string) => {
        if (fn === "get_ai_monthly_spend_summary") return Promise.resolve({ data: { spent_usd: 2, budget_usd: 1, calls_count: 10 }, error: null });
        return Promise.resolve({ data: "usage-1", error: null });
      },
    } as unknown as SupabaseClient<Database>;
    const fakePause = makeFakeModel();
    const pausedRes = await buildStudentNotes({ admin: pausedAdmin, studentId: "stu-1", fastModelOverride: fakePause.model });
    expect(pausedRes.status).toBe("paused_budget");
    expect(fakePause.getCalls()).toBe(0);

    const errSb = {
      from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ order: () => ({ limit: () => Promise.resolve({ data: null, error: { message: "boom" } }) }) }) }) }) }),
    } as unknown as SupabaseClient<Database>;
    const toolRes = await listEmailsTool({ supabase: errSb }, { studentId: "11111111-1111-4111-8111-111111111111", limit: 10 });
    expect(toolRes).toEqual({ error: "list_emails failed: boom" });
  });

  it("registers all 17 read-only assistant tools with zod input schemas", () => {
    expect(ASSISTANT_TOOL_REGISTRY.map((t) => t.name)).toEqual([
      "find_student", "get_student_file", "get_student_notes", "list_applications",
      "list_emails", "get_email", "search_emails", "get_reply_templates", "get_university", "search_catalog",
      "search_training_centres", "get_training_centre",
      "agency_stats", "student_history", "similar_cases", "refusal_patterns", "get_student_identity",
    ]);
  });
});
