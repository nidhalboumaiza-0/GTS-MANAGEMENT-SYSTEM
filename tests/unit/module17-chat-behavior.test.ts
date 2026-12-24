import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

vi.mock("server-only", () => ({}));

import { buildStatsCardFromToolResult, buildStudentChoicesCard } from "@/features/assistant/chat/chat-card-builders";
import { buildSessionChatTools, type ChatToolCollector } from "@/features/assistant/chat/chat-tools";
import { filterAndVerifyProposedPins, isSensitivePinnedFact, stripSensitiveFromMemory } from "@/features/assistant/chat/redact-sensitive";
import { runChatScopeGuard } from "@/features/assistant/chat/scope-guard";
import type { ChatMessageItem } from "@/features/assistant/chat/types";
import { getTodayAiUsageCount } from "@/lib/ai/usage";

describe("Module 17 Part B: scope guard, cards, tool errors, redaction & quota isolation", () => {
  it("B9: refuses mixed off-topic prompts even when 'France', 'étudiant', or 'Tunis' appears", async () => {
    const prompts = [
      "Combien de buts a marqué la France hier ?",
      "Donne moi une recette de couscous pour un étudiant",
      "Quel temps fait-il à Tunis ?",
    ];
    for (const text of prompts) {
      const res = await runChatScopeGuard({ text, skipModelCheck: true });
      expect(res.decision, `Expected off_topic for: ${text}`).toBe("off_topic");
    }
  });

  it("B8: StatsMiniCard hides percentage when too_small and StudentChoicesCard builds links for 2+ matches", () => {
    const card = buildStatsCardFromToolResult("agency_stats", {
      rows: [
        { label: "Lyon", total: 2, accepted: 1, decided: 1, acceptance_rate: 100, too_small: true },
        { label: "Bordeaux", total: 12, accepted: 8, decided: 10, acceptance_rate: 80, too_small: false },
      ],
    });
    expect(card?.rows[0]).toEqual({ label: "Lyon", value: "", sampleSize: 2, tooSmall: true });
    expect(card?.rows[1]).toEqual({ label: "Bordeaux", value: "80%", sampleSize: 12, tooSmall: false });

    const choices = buildStudentChoicesCard({
      candidates: [
        { id: "s-1", first_name: "Amine", last_name: "Trabelsi" },
        { id: "s-2", first_name: "Amine", last_name: "Gharbi" },
      ],
    });
    expect(choices?.choices).toEqual([
      { id: "s-1", label: "Amine Trabelsi", href: "/students/s-1" },
      { id: "s-2", label: "Amine Gharbi", href: "/students/s-2" },
    ]);
    expect(buildStudentChoicesCard({ candidates: [{ id: "s-1", first_name: "Solo", last_name: "One" }] })).toBeNull();
  });

  it("B8 & B10: propose_email_draft fills recipient from emails.sender, flags no-reply, list_pdf_forms exists, and tool errors record status error", async () => {
    const fakeDb = {
      from: (table: string) => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: table === "emails" ? { sender: "no-reply@campusfrance.org" } : null,
                error: null,
              }),
            }),
            order: () => ({ limit: async () => ({ data: [{ id: "tpl-1", name: "Cerfa 14571", form_type: "flat", mapping_status: "ready" }], error: null }) }),
          }),
        }),
      }),
      rpc: async () => ({ data: null, error: { message: "boom" } }),
    } as unknown as SupabaseClient<Database>;

    const collector: ChatToolCollector = { traces: [], sources: [], cards: [] };
    const tools = buildSessionChatTools({ supabase: fakeDb, actorUserId: "u-1", collector });
    expect(tools.list_pdf_forms).toBeDefined();
    expect(tools.propose_email_draft).toBeDefined();

    const draftTool = tools.propose_email_draft as unknown as { execute: (input: unknown, opts: unknown) => Promise<Record<string, unknown>> };
    const draftRes = await draftTool.execute({ subject: "Relance", body: "Bonjour...", language: "fr", sourceEmailId: "11111111-1111-4111-8111-111111111111" }, {});
    expect(draftRes.recipient).toBe("no-reply@campusfrance.org");
    expect(draftRes.isNoReply).toBe(true);
    expect(collector.cards[0]).toMatchObject({ kind: "email_draft", isNoReply: true, recipient: "no-reply@campusfrance.org" });

    const listTool = tools.list_pdf_forms as unknown as { execute: (input: unknown, opts: unknown) => Promise<{ forms: unknown[] }> };
    const listRes = await listTool.execute({}, {});
    expect(listRes.forms).toHaveLength(1);

    const failTool = tools.agency_stats as unknown as { execute: (input: unknown, opts: unknown) => Promise<Record<string, unknown>> };
    const failRes = await failTool.execute({ groupBy: "country" }, {});
    expect(String(failRes.error)).toContain("The search failed");
    expect(collector.traces.find((tr) => tr.toolName === "agency_stats")?.status).toBe("error");
  });

  it("A4: redacts passport, CIN, password, and IBAN; blocks sensitive pins; verifies verbatim pins", () => {
    const dirty = "Passeport AB1234567 CIN 09876543 mot de passe: secretPassword1 IBAN TN5910006035183598478831";
    const cleaned = stripSensitiveFromMemory(dirty);
    expect(cleaned).not.toContain("AB1234567");
    expect(cleaned).not.toContain("09876543");
    expect(cleaned).not.toContain("secretPassword1");
    expect(cleaned).not.toContain("TN5910006035183598478831");

    expect(isSensitivePinnedFact({ label: "Passport", value: "AB1234567" })).toBe(true);
    expect(isSensitivePinnedFact({ label: "Deadline", value: "15/02/2027" })).toBe(false);

    const folded: ChatMessageItem[] = [{
      id: "m1", threadId: "t1", role: "user", content: "La date limite est 15/02/2027 pour Bordeaux.",
      toolCalls: [], sources: [], cardData: null, isInterrupted: false, createdAt: new Date().toISOString(),
    }];
    const kept = filterAndVerifyProposedPins([
      { label: "Deadline", value: "15/02/2027", kind: "date" },
      { label: "Hallucinated", value: "99/99/2099", kind: "date" },
      { label: "Passport", value: "AB1234567", kind: "ref" },
    ], folded, []);
    expect(kept).toHaveLength(1);
    expect(kept[0].value).toBe("15/02/2027");
  });

  it("B12: general daily AI usage query excludes chat_turn, chat_scope_guard, chat_compact, and chat_off_topic", async () => {
    let seenFilter = "";
    const fakeDb = {
      from: () => ({
        select: () => ({
          eq: () => ({
            not: (col: string, op: string, val: string) => {
              seenFilter = `${col}:${op}:${val}`;
              return { gte: () => Promise.resolve({ count: 3, error: null }) };
            },
          }),
        }),
      }),
    } as unknown as SupabaseClient<Database>;
    const count = await getTodayAiUsageCount(fakeDb, "u-1");
    expect(count).toBe(3);
    expect(seenFilter).toBe("feature:in:(chat_turn,chat_scope_guard,chat_compact,chat_off_topic)");
  });
});
