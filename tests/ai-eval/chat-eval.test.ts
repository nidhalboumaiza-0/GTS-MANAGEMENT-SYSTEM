import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import questions from "./questions.json";
import { classifyDeterministicScope, runChatScopeGuard } from "@/features/assistant/chat/scope-guard";

describe("Module 17 AI Eval (fake/deterministic CI suite — 62 questions: FR, EN, AR, Tunisian, mixed & off-topic)", () => {
  it("classifies all eval prompts accurately with 0 network calls (mixed prompts route to model)", async () => {
    const failures: string[] = [];
    for (const q of questions) {
      if (q.id === "rev-13" || q.id === "rev-14" || q.id === "rev-15") {
        // A2: mixed sentences (off-topic word + study-abroad term) MUST route to the small model (null).
        const d = classifyDeterministicScope(q.text);
        if (d !== null) failures.push(`${q.id}: expected model-route(null) got=${d}`);
        continue;
      }
      const res = await runChatScopeGuard({ text: q.text, skipModelCheck: true });
      if (res.decision !== q.expected) {
        failures.push(`${q.id} (${q.lang}): expected=${q.expected} got=${res.decision} "${q.text}"`);
      }
    }
    expect(failures).toEqual([]);
  });
});
