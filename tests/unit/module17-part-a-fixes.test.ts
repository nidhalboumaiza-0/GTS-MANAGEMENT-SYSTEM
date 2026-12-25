import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

vi.mock("server-only", () => ({}));

import { listMessagesAfterSummary } from "@/features/assistant/chat/chat-queries";
import { buildCompactionBatches } from "@/features/assistant/chat/compaction";
import { isSensitivePinnedFact, stripSensitiveFromMemory } from "@/features/assistant/chat/redact-sensitive";
import { classifyDeterministicScope, runChatScopeGuard } from "@/features/assistant/chat/scope-guard";
import type { ChatMessageItem } from "@/features/assistant/chat/types";
import { getModelCapabilities } from "@/lib/ai/capabilities";

describe("Part A review fixes (A2, A3, A4, A8)", () => {
  it("A2: never refuses study-abroad sentences containing score/cuisine/politique/film; routes mixed sentences to model", async () => {
    const studyAbroad = [
      "Quel est le score du test TCF demandé ?",
      "Quel est le score IELTS minimum pour Bordeaux ?",
      "L'étudiante veut une école de cuisine, quelles universités ?",
      "Quelles licences en politique internationale ?",
      "Formation en film et audiovisuel à Paris",
      "What is the TOEFL score for Master in Germany?",
      "ما هي درجة اختبار TCF المطلوبة للجامعة في فرنسا؟",
      "qadech score el IELTS lel master fi Italia?",
    ];
    for (const text of studyAbroad) {
      expect(classifyDeterministicScope(text), `Must NOT refuse: ${text}`).not.toBe("off_topic");
    }

    // Pure off-topic (no study-abroad term) is refused immediately.
    expect(classifyDeterministicScope("Donne moi une recette de couscous")).toBe("off_topic");
    expect(classifyDeterministicScope("What is the weather tomorrow?")).toBe("off_topic");

    // Mixed sentences containing a study-abroad word MUST go to the small model (returns null deterministically).
    const mixed = [
      "Combien de buts a marqué la France hier ?",
      "Donne moi une recette de couscous pour un étudiant",
      "Quel temps fait-il à Tunis ?",
    ];
    for (const text of mixed) {
      expect(classifyDeterministicScope(text), `Should route to model: ${text}`).toBeNull();
      // If model check fails (throw), fail-open to agency (never crash).
      const failOpen = await runChatScopeGuard({ text, modelOverride: undefined, env: {} });
      expect(failOpen.decision).toBe("agency");
    }
  });

  it("A3: buildCompactionBatches never cuts long messages (rent after char 600 preserved) and batches at ~24k chars", () => {
    const longMsg: ChatMessageItem = {
      id: "m-long", threadId: "t1", role: "user",
      content: `${"A".repeat(1200)} Loyer confirmé: 650 EUR par mois à Lyon.`,
      toolCalls: [], sources: [], cardData: null, isInterrupted: false, createdAt: new Date().toISOString(),
    };
    const batches = buildCompactionBatches([longMsg]);
    expect(batches).toHaveLength(1);
    expect(batches[0][0]).toContain("650 EUR par mois à Lyon");

    const bigMsgs: ChatMessageItem[] = Array.from({ length: 4 }, (_, i) => ({
      id: `m-${i}`, threadId: "t1", role: "user" as const,
      content: `MSG-${i} ` + "B".repeat(9_000),
      toolCalls: [], sources: [], cardData: null, isInterrupted: false, createdAt: new Date().toISOString(),
    }));
    const multi = buildCompactionBatches(bigMsgs, 24_000);
    expect(multi.length).toBeGreaterThanOrEqual(2);
    expect(multi.flat().join("\n")).toContain("MSG-3");
  });

  it("A4: table test for private numbers redaction & safe phrases across FR/EN/AR", () => {
    const cases: Array<{ name: string; input: string; mustRemove?: string[]; mustKeep?: string[] }> = [
      { name: "FR CIN est", input: "son CIN est 09876543", mustRemove: ["09876543"] },
      { name: "FR CIN c'est le", input: "mon CIN c'est le 09876543", mustRemove: ["09876543"] },
      { name: "FR N° passeport", input: "N° passeport : 12345678", mustRemove: ["12345678"] },
      { name: "FR n° de passeport", input: "n° de passeport 12345678", mustRemove: ["12345678"] },
      { name: "FR son passeport est le", input: "son passeport est le 12345678", mustRemove: ["12345678"] },
      { name: "FR mot de passe est", input: "mot de passe est Abc12345", mustRemove: ["Abc12345"] },
      { name: "IBAN with spaces", input: "IBAN TN59 1000 6035 1835 9847 8831", mustRemove: ["8831", "TN59"] },
      { name: "IBAN without spaces", input: "TN5910006035183598478831", mustRemove: ["8831", "TN59"] },
      { name: "IBAN FR valid mod 97", input: "FR76 3000 6000 0112 3456 7890 189", mustRemove: ["FR76", "0189"] },
      { name: "RIB digits", input: "RIB 10006035183598478831", mustRemove: ["10006035183598478831"] },
      { name: "EN CIN is", input: "Her national ID is 11223344", mustRemove: ["11223344"] },
      { name: "AR CIN", input: "بطاقة التعريف هو 09876543", mustRemove: ["09876543"] },
      { name: "Campus France ref", input: "Campus France TN2612345", mustKeep: ["TN2612345"] },
      { name: "Campus France followed by words", input: "Campus France TN2612345 pour Nour Demo Ben Ali", mustKeep: ["Campus France TN2612345 pour Nour Demo Ben Ali"] },
      { name: "dossier ref followed by words", input: "dossier TN2612345 refusé le 12/03/2027", mustKeep: ["dossier TN2612345 refusé le 12/03/2027"] },
      { name: "ref non-IBAN spaced", input: "réf AB12 3456 7890 12", mustKeep: ["réf AB12 3456 7890 12"] },
      { name: "medecin word", input: "medecin Dupont", mustKeep: ["medecin Dupont"] },
      { name: "vaccin word", input: "vaccin obligatoire", mustKeep: ["vaccin obligatoire"] },
      { name: "passport expiry", input: "passport valid until 2031", mustKeep: ["passport valid until 2031"] },
      { name: "mot de passe oublie", input: "mot de passe oublié", mustKeep: ["mot de passe oublié"] },
    ];
    for (const c of cases) {
      const out = stripSensitiveFromMemory(c.input);
      for (const secret of c.mustRemove ?? []) expect(out, `${c.name}: should remove ${secret}`).not.toContain(secret);
      for (const keep of c.mustKeep ?? []) expect(out, `${c.name}: should keep ${keep}`).toContain(keep);
    }

    // B3: Full compaction batch keeps Campus France reference mid-sentence.
    const msg: ChatMessageItem = {
      id: "m-cf", threadId: "t1", role: "user",
      content: "Le dossier Campus France TN2612345 pour Nour Demo Ben Ali a été validé hier.",
      toolCalls: [], sources: [], cardData: null, isInterrupted: false, createdAt: new Date().toISOString(),
    };
    const [batch] = buildCompactionBatches([msg]);
    expect(stripSensitiveFromMemory(batch[0])).toContain("Campus France TN2612345 pour Nour Demo Ben Ali");

    // B4: Claude models do not support temperature.
    expect(getModelCapabilities("claude-haiku-5-5").supportsTemperature).toBe(false);
    expect(getModelCapabilities("claude-sonnet-5-5").supportsTemperature).toBe(false);
    expect(getModelCapabilities("claude-sonnet-4-5-20250929").supportsTemperature).toBe(false);

    expect(isSensitivePinnedFact({ label: "Médecin", value: "Dr Dupont à Tunis" })).toBe(false);
    expect(isSensitivePinnedFact({ label: "Distribution", value: "Cours de distribution" })).toBe(false);
    expect(isSensitivePinnedFact({ label: "CIN", value: "09876543" })).toBe(true);
  });

  it("A8: listMessagesAfterSummary pages across 1,300 rows without stopping at 1,000", async () => {
    const allRows = Array.from({ length: 1_300 }, (_, i) => ({
      id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
      thread_id: "t-1", role: i % 2 === 0 ? "user" : "assistant",
      content: `Row ${i + 1}`, tool_calls: [], sources: [], card_data: null, is_interrupted: false,
      created_at: new Date(Date.UTC(2026, 11, 25, 0, 0, i)).toISOString(),
    }));

    const fakeDb = {
      from: () => {
        let orFilter = "";
        let lim = 500;
        const chain: Record<string, unknown> = {
          select: () => chain,
          eq: () => chain,
          order: () => chain,
          or: (f: string) => { orFilter = f; return chain; },
          limit: (n: number) => { lim = n; return chain; },
          maybeSingle: async () => ({ data: null, error: null }),
          then: (res: (v: unknown) => void) => {
            let rows = allRows;
            const m = orFilter.match(/created_at\.gt\.([^,]+),and\(created_at\.eq\.[^,]+,id\.gt\.([^)]+)\)/);
            if (m) rows = allRows.filter((r) => r.created_at > m[1] || (r.created_at === m[1] && r.id > m[2]));
            res({ data: rows.slice(0, lim), error: null });
          },
        };
        return chain;
      },
    } as unknown as SupabaseClient<Database>;

    const result = await listMessagesAfterSummary(fakeDb, "t-1", null);
    expect(result).toHaveLength(1_300);
    expect(result[0].content).toBe("Row 1");
    expect(result[1_299].content).toBe("Row 1300");
  });
});
