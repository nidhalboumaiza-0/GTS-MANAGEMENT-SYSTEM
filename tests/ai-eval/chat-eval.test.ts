import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import questions from "./questions.json";
import { runChatScopeGuard } from "@/features/assistant/chat/scope-guard";

describe("Module 17 AI Eval (fake/deterministic CI suite — 44 questions: FR, EN, AR, Tunisian, off-topic)", () => {
  it("classifies all 44 multilingual eval prompts accurately with 0 network calls", async () => {
    const failures: string[] = [];
    for (const q of questions) {
      const res = await runChatScopeGuard({ text: q.text, skipModelCheck: true });
      if (res.decision !== q.expected) {
        failures.push(`${q.id} (${q.lang}): expected=${q.expected} got=${res.decision} "${q.text}"`);
      }
    }
    expect(failures).toEqual([]);
  });
});
