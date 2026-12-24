import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { compactChatThread } from "@/features/assistant/chat/compaction";
import { buildPromptMessagesInCacheOrder, FIXED_ASSISTANT_SYSTEM_INSTRUCTIONS } from "@/features/assistant/chat/prompt-builder";
import { getFixedGreetingReply, getFixedRefusalReply, isEmailDraftRequest, runChatScopeGuard } from "@/features/assistant/chat/scope-guard";
import type { ChatMessageItem } from "@/features/assistant/chat/types";
import { computeBudgetThresholds, DEFAULT_AI_MONTHLY_BUDGET_USD } from "@/lib/ai/usage";
import { createFakeLanguageModel } from "@/lib/ai/fake-model";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

function makeMsg(idx: number, role: "user" | "assistant", content: string): ChatMessageItem {
  return {
    id: `m-${idx}`, threadId: "t-1", role, content,
    toolCalls: [], sources: [], cardData: null, isInterrupted: false,
    createdAt: new Date(Date.UTC(2026, 11, 24, 10, idx)).toISOString(),
  };
}

describe("Module 17: AI chat budget, scope guard, prompt cache order & 3x compaction", () => {
  it("B12: sets default monthly budget to $10, warns at 80%, pauses chat at 90%, pauses rest at 100%", () => {
    expect(DEFAULT_AI_MONTHLY_BUDGET_USD).toBe(10);
    expect(computeBudgetThresholds(7.9, 10)).toMatchObject({ isWarning80: false, isChatPaused90: false, isPaused100: false });
    expect(computeBudgetThresholds(8.2, 10)).toMatchObject({ isWarning80: true, isChatPaused90: false, isPaused100: false });
    expect(computeBudgetThresholds(9.0, 10)).toMatchObject({ isWarning80: true, isChatPaused90: true, isPaused100: false });
    expect(computeBudgetThresholds(10.0, 10)).toMatchObject({ isWarning80: true, isChatPaused90: true, isPaused100: true });
  });

  it("B8: scope guard handles greetings, obvious off-topic, agency queries, short follow-ups & draft intent", async () => {
    expect((await runChatScopeGuard({ text: "Bonjour !", skipModelCheck: true })).decision).toBe("greeting");
    expect((await runChatScopeGuard({ text: "أهلا", skipModelCheck: true })).decision).toBe("greeting");
    expect((await runChatScopeGuard({ text: "Donne moi une recette de couscous", skipModelCheck: true })).decision).toBe("off_topic");
    expect((await runChatScopeGuard({ text: "Tell me a joke about football", skipModelCheck: true })).decision).toBe("off_topic");
    expect((await runChatScopeGuard({ text: "Quels étudiants ont un visa refusé ?", skipModelCheck: true })).decision).toBe("agency");
    expect((await runChatScopeGuard({ text: "Et lui ?", previousUserText: "Quel est le statut du visa de Amine ?", skipModelCheck: true })).decision).toBe("agency");
    expect(isEmailDraftRequest("Rédige un brouillon d'e-mail pour Bordeaux")).toBe(true);
    expect(isEmailDraftRequest("Combien d'étudiants en France ?")).toBe(false);
    expect(getFixedGreetingReply("ar")).toContain("مساعد");
    expect(getFixedRefusalReply("fr")).toContain("agence");
  });

  it("B4: builds prompt in strict cache order (fixed system without date/student, then memory, then recent, then date + question)", () => {
    expect(FIXED_ASSISTANT_SYSTEM_INSTRUCTIONS).not.toMatch(/2026-12-\d\d/);
    const built = buildPromptMessagesInCacheOrder({
      pinned: [{ id: "p1", kind: "student", label: "Student", value: "Amine Trabelsi" }],
      summary: "Previous summary keeping ref DOS-2027-44",
      recentMessages: [makeMsg(1, "user", "Quelle université ?"), makeMsg(2, "assistant", "Université de Bordeaux")],
      newUserText: "Quelles pièces manquent ?",
      openStudent: { id: "stu-1", fullName: "Amine Trabelsi" },
      now: new Date("2026-12-24T12:00:00Z"),
    });
    expect(built.system).toBe(FIXED_ASSISTANT_SYSTEM_INSTRUCTIONS);
    expect(String(built.messages[0].content)).toContain("DOS-2027-44");
    expect(String(built.messages[0].content)).toContain("Amine Trabelsi");
    expect(String(built.messages[built.messages.length - 1].content)).toContain("2026-12-24");
    expect(String(built.messages[built.messages.length - 1].content)).toContain("Quelles pièces manquent ?");
  });

  it("B5: compacts 60 messages across 3 compactions while keeping a fact from message 2", async () => {
    let savedSummary: string | null = null;
    let savedUntil: string | null = null;
    const mockAdmin = {
      from: () => ({
        update: (patch: { summary?: string; summary_until_message_id?: string }) => {
          if (patch.summary !== undefined) savedSummary = patch.summary;
          if (patch.summary_until_message_id !== undefined) savedUntil = patch.summary_until_message_id;
          return {
            eq: () => ({
              or: () => ({ select: () => ({ maybeSingle: async () => ({ data: { id: "t-1" }, error: null }) }) }),
              then: (resolve: (v: unknown) => void) => resolve({ error: null }),
            }),
          };
        },
      }),
    } as unknown as SupabaseClient<Database>;

    const all: ChatMessageItem[] = [];
    all.push(makeMsg(1, "user", "Nous ouvrons le dossier d'Amine."));
    all.push(makeMsg(2, "assistant", "Important: deadline unique campus-france est le 15/02/2027 ref CF-9981."));
    for (let i = 3; i <= 60; i += 1) {
      all.push(makeMsg(i, i % 2 === 1 ? "user" : "assistant", `Message de suivi numéro ${i} sur le dossier d'étude.`));
    }

    const summaryPayload = JSON.stringify({
      summary: "deadline unique campus-france est le 15/02/2027 ref CF-9981. Autres échanges de suivi condensés.",
      proposedPins: [],
    });
    const model = createFakeLanguageModel({
      responses: [
        { type: "text", text: summaryPayload },
        { type: "text", text: summaryPayload },
        { type: "text", text: summaryPayload },
      ],
    });

    for (const sliceEnd of [20, 40, 60]) {
      const res = await compactChatThread({
        admin: mockAdmin, userId: "u-1", threadId: "t-1",
        existingSummary: savedSummary, summaryUntilMessageId: savedUntil,
        pinned: [{ id: "pin-1", kind: "date", label: "Deadline", value: "15/02/2027 CF-9981" }],
        allMessages: all.slice(0, sliceEnd), modelOverride: model,
        env: { ANTHROPIC_API_KEY: "fake-key", AI_FAST_MODEL: "claude-haiku-5-5" },
      });
      expect(res.skipped).toBeUndefined();
      expect(res.foldedCount).toBeGreaterThan(0);
    }
    expect(savedSummary ?? "").toContain("CF-9981");
    expect(savedSummary ?? "").toContain("15/02/2027");
  });
});
