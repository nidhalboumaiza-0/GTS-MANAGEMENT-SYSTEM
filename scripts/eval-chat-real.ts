import fs from "node:fs";
import path from "node:path";
import { generateText } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { estimateAiCostUsd } from "../src/lib/ai/pricing";
import { runChatScopeGuard } from "../src/features/assistant/chat/scope-guard";

// D4: Real-model eval script for Module 17.
// Runs only when ANTHROPIC_API_KEY + AI_FAST_MODEL are set (uses ANTHROPIC_BASE_URL if provided).
// Prints score, failures, and estimated cost without printing any secret.

async function main() {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  const modelId = process.env.AI_FAST_MODEL?.trim();
  if (!apiKey || !modelId) {
    console.log("NOT TESTED: ANTHROPIC_API_KEY or AI_FAST_MODEL is missing.");
    process.exit(0);
  }
  const questions = JSON.parse(fs.readFileSync(path.resolve("tests/ai-eval/questions.json"), "utf8")) as Array<{
    id: string; lang: string; expected: string; text: string;
  }>;
  const sample = questions.slice(0, 12);
  const provider = createAnthropic({ apiKey, ...(process.env.ANTHROPIC_BASE_URL ? { baseURL: process.env.ANTHROPIC_BASE_URL } : {}) });
  let passed = 0;
  let totalIn = 0;
  let totalOut = 0;
  const failures: string[] = [];

  for (const q of sample) {
    try {
      const guard = await runChatScopeGuard({ text: q.text, modelOverride: provider(modelId), env: process.env });
      if (guard.decision === q.expected) passed += 1;
      else failures.push(`${q.id}: expected=${q.expected} got=${guard.decision}`);
      if (guard.usedModel) {
        totalIn += 160;
        totalOut += 20;
      }
    } catch (err) {
      failures.push(`${q.id}: ERROR ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // Probe one short text response to confirm chat generation works on the configured endpoint.
  let probeOk = false;
  try {
    const r = await generateText({ model: provider(modelId), prompt: "Réponds uniquement: OK" });
    totalIn += r.usage?.inputTokens ?? 0;
    totalOut += r.usage?.outputTokens ?? 0;
    probeOk = r.text.trim().length > 0;
  } catch (err) {
    failures.push(`probe: ERROR ${err instanceof Error ? err.message : String(err)}`);
  }

  const cost = estimateAiCostUsd({ model: modelId, inputTokens: totalIn, outputTokens: totalOut, cacheReadTokens: 0 });
  console.log(JSON.stringify({ model: modelId, passed, total: sample.length, probeOk, estimatedCostUsd: cost, failures }, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
