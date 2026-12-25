import fs from "node:fs";
import path from "node:path";
import { generateText } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { estimateAiCostUsd } from "../src/lib/ai/pricing";
import { runChatScopeGuard } from "../src/features/assistant/chat/scope-guard";

// Real-model eval script for Module 17 / 17B.
// Evaluates ALL questions in tests/ai-eval/questions.json using ANTHROPIC_API_KEY + AI_FAST_MODEL
// (and ANTHROPIC_BASE_URL if set). Logs NOT TESTED honestly if key is missing or rate-limited.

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
  const provider = createAnthropic({
    apiKey,
    ...(process.env.ANTHROPIC_BASE_URL ? { baseURL: process.env.ANTHROPIC_BASE_URL } : {}),
  });
  let passed = 0;
  let rateLimited = 0;
  let modelCalls = 0;
  let totalIn = 0;
  let totalOut = 0;
  const failures: string[] = [];

  for (const q of questions) {
    try {
      const guard = await runChatScopeGuard({ text: q.text, modelOverride: provider(modelId), env: process.env });
      if (guard.usedModel) {
        modelCalls += 1;
        totalIn += 160;
        totalOut += 20;
      }
      if (guard.decision === q.expected) passed += 1;
      else failures.push(`${q.id}: expected=${q.expected} got=${guard.decision} (usedModel=${guard.usedModel})`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/429|rate.?limit|quota/i.test(msg)) rateLimited += 1;
      failures.push(`${q.id}: ERROR ${msg}`);
    }
  }

  let probeOk = false;
  try {
    const r = await generateText({ model: provider(modelId), prompt: "Réponds uniquement: OK" });
    totalIn += r.usage?.inputTokens ?? 0;
    totalOut += r.usage?.outputTokens ?? 0;
    probeOk = r.text.trim().length > 0;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/429|rate.?limit|quota/i.test(msg)) rateLimited += 1;
    failures.push(`probe: ERROR ${msg}`);
  }

  const cost = estimateAiCostUsd({ model: modelId, inputTokens: totalIn, outputTokens: totalOut, cacheReadTokens: 0 });
  const status = rateLimited > 0 ? "NOT TESTED (rate-limited)" : "TESTED";
  console.log(JSON.stringify({ status, model: modelId, passed, total: questions.length, modelCalls, rateLimited, probeOk, estimatedCostUsd: cost, failures }, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
