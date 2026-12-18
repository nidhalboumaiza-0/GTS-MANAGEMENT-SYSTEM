import { tool } from "ai";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import ar from "../../messages/ar.json";
import en from "../../messages/en.json";
import fr from "../../messages/fr.json";

vi.mock("server-only", () => ({}));

import {
  AiNotConfiguredError,
  AiRateLimitedError,
  calculateBackoffDelayMs,
  createAiWorkQueue,
  createFakeLanguageModel,
  createFakeTranscriptionModel,
  generateAiStructured,
  generateAiText,
  getAiModelId,
  getAiStatus,
  getModelCapabilities,
  isAiConfigured,
  transcribeAiAudio,
} from "@/lib/ai";

describe("Module 13: AI foundation", () => {
  it("reads model IDs from env vars and reports not configured when GROQ_API_KEY is empty", async () => {
    const emptyEnv = {
      GROQ_API_KEY: "",
      GROQ_SUMMARY_MODEL: "openai/gpt-oss-20b",
      GROQ_CHAT_MODEL: "openai/gpt-oss-120b",
      GROQ_STT_MODEL: "whisper-large-v3-turbo",
    };

    expect(isAiConfigured(emptyEnv)).toBe(false);
    expect(getAiModelId("summary", emptyEnv)).toBe("openai/gpt-oss-20b");
    expect(getAiModelId("chat", emptyEnv)).toBe("openai/gpt-oss-120b");
    expect(getAiModelId("stt", emptyEnv)).toBe("whisper-large-v3-turbo");
    expect(getAiStatus(emptyEnv)).toEqual({
      configured: false,
      models: {
        summary: "openai/gpt-oss-20b",
        chat: "openai/gpt-oss-120b",
        stt: "whisper-large-v3-turbo",
      },
    });

    await expect(
      generateAiText({ feature: "test", prompt: "Bonjour", env: emptyEnv }),
    ).rejects.toBeInstanceOf(AiNotConfiguredError);

    expect(
      getAiModelId("summary", { ...emptyEnv, GROQ_SUMMARY_MODEL: "qwen/qwen3.8-27b" }),
    ).toBe("qwen/qwen3.8-27b");
  });

  it("supports fake text, tool calling, structured output, JSON mode + Zod fallback, and STT without network", async () => {
    expect(getModelCapabilities("openai/gpt-oss-120b").supportsToolCalling).toBe(true);
    expect(getModelCapabilities("openai/gpt-oss-120b").supportsStructuredOutput).toBe(true);
    expect(getModelCapabilities("llama-3.1-8b-instant").supportsStructuredOutput).toBe(false);

    const toolFake = createFakeLanguageModel({
      modelId: "fake/gpt-oss-120b",
      responses: [
        {
          type: "tool-call",
          toolCallId: "call-1",
          toolName: "lookupStudent",
          input: JSON.stringify({ name: "Seif" }),
          inputTokens: 10,
          outputTokens: 5,
        },
        {
          type: "text",
          text: "Seif has 1 missing document.",
          inputTokens: 20,
          outputTokens: 9,
        },
      ],
    });

    const textResult = await generateAiText({
      feature: "chat",
      prompt: "What is Seif missing?",
      modelOverride: toolFake,
      maxSteps: 3,
      tools: {
        lookupStudent: tool({
          description: "Lookup student",
          inputSchema: z.object({ name: z.string() }),
          execute: async ({ name }) => ({ name, missing: ["Passport"] }),
        }),
      },
    });

    expect(textResult.text).toBe("Seif has 1 missing document.");
    expect(textResult.steps).toHaveLength(2);
    expect(textResult.inputTokens).toBe(30);
    expect(textResult.outputTokens).toBe(14);

    const schema = z.object({
      summary: z.string().min(1),
      urgency: z.enum(["low", "medium", "high"]),
    });

    const structuredModel = createFakeLanguageModel({
      modelId: "openai/gpt-oss-20b",
      responses: [
        { type: "text", text: JSON.stringify({ summary: "Campus France deadline", urgency: "high" }) },
      ],
    });
    const structuredRes = await generateAiStructured({
      feature: "summary",
      prompt: "Summarize email",
      schema,
      modelOverride: structuredModel,
    });
    expect(structuredRes.mode).toBe("structured_output");
    expect(structuredRes.object).toEqual({ summary: "Campus France deadline", urgency: "high" });

    const jsonOnlyModel = createFakeLanguageModel({
      modelId: "llama-3.1-8b-instant",
      responses: [
        { type: "text", text: "```json\n{\"summary\":\"Visa appointment\",\"urgency\":\"medium\"}\n```" },
      ],
    });
    const jsonFallbackRes = await generateAiStructured({
      feature: "summary",
      prompt: "Summarize email",
      schema,
      modelOverride: jsonOnlyModel,
    });
    expect(jsonFallbackRes.mode).toBe("json_mode");
    expect(jsonFallbackRes.object).toEqual({ summary: "Visa appointment", urgency: "medium" });

    const badJsonModel = createFakeLanguageModel({
      modelId: "llama-3.1-8b-instant",
      responses: [{ type: "text", text: JSON.stringify({ summary: "", urgency: "urgent" }) }],
    });
    await expect(
      generateAiStructured({ feature: "summary", prompt: "Bad", schema, modelOverride: badJsonModel }),
    ).rejects.toMatchObject({ code: "invalidModelOutput" });

    const sttModel = createFakeTranscriptionModel({
      text: "Prépare une réponse pour Seif",
      language: "fr",
      durationInSeconds: 2.5,
    });
    const sttRes = await transcribeAiAudio({
      feature: "stt",
      audio: new Uint8Array([1, 2, 3]),
      mediaType: "audio/webm",
      modelOverride: sttModel,
    });
    expect(sttRes.text).toBe("Prépare une réponse pour Seif");
  });

  it("retries 429 rate limits with backoff, queues work in FIFO order, and provides localized busy messages", async () => {
    const delays: number[] = [];
    const queue = createAiWorkQueue();
    const order: string[] = [];

    const recoveringModel = createFakeLanguageModel({
      failWith429Times: 2,
      responses: [{ type: "text", text: "Recovered after backoff" }],
    });

    const p1 = generateAiText({
      feature: "summary",
      prompt: "first",
      modelOverride: recoveringModel,
      retryPolicy: {
        queue,
        maxRetries: 3,
        baseDelayMs: 100,
        maxDelayMs: 1000,
        random: () => 0.5,
        sleep: async (ms) => {
          delays.push(ms);
        },
      },
    }).then((r) => {
      order.push("p1");
      return r;
    });

    const secondModel = createFakeLanguageModel({
      responses: [{ type: "text", text: "Second queued item" }],
    });
    const p2 = generateAiText({
      feature: "summary",
      prompt: "second",
      modelOverride: secondModel,
      retryPolicy: { queue },
    }).then((r) => {
      order.push("p2");
      return r;
    });

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1.text).toBe("Recovered after backoff");
    expect(r2.text).toBe("Second queued item");
    expect(order).toEqual(["p1", "p2"]);
    expect(delays).toHaveLength(2);
    expect(delays[1]).toBeGreaterThanOrEqual(delays[0]);
    expect(calculateBackoffDelayMs(1, { baseDelayMs: 100, maxDelayMs: 1000, random: () => 0 })).toBe(200);

    const alwaysLimited = createFakeLanguageModel({
      failWith429Times: 10,
      responses: [{ type: "text", text: "never reached" }],
    });
    await expect(
      generateAiText({
        feature: "chat",
        prompt: "fail 429",
        modelOverride: alwaysLimited,
        retryPolicy: { queue, maxRetries: 2, baseDelayMs: 10, sleep: async () => {} },
      }),
    ).rejects.toBeInstanceOf(AiRateLimitedError);

    expect(fr.ai.errors.rateLimited.length).toBeGreaterThan(5);
    expect(en.ai.errors.rateLimited).toContain("busy");
    expect(ar.ai.errors.rateLimited.length).toBeGreaterThan(5);
  });
});
