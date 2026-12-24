import { tool, type ModelMessage } from "ai";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import ar from "../../messages/ar.json";
import en from "../../messages/en.json";
import fr from "../../messages/fr.json";

vi.mock("server-only", () => ({}));

import {
  AiRateLimitedError,
  buildModelPromptMessages,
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
  isSttConfigured,
  transcribeAiAudio,
} from "@/lib/ai";

describe("Module 13B: Claude AI foundation, caching & multimodal support", () => {
  it("selects Claude models and Groq STT from env vars and reports not configured when ANTHROPIC_API_KEY is empty", async () => {
    const emptyEnv = {
      ANTHROPIC_API_KEY: "",
      AI_FAST_MODEL: "claude-haiku-5-5",
      AI_STRONG_MODEL: "claude-sonnet-5-5",
      GROQ_API_KEY: "",
      GROQ_STT_MODEL: "whisper-large-v3-turbo",
    };

    expect(isAiConfigured(emptyEnv)).toBe(false);
    expect(isSttConfigured(emptyEnv)).toBe(false);
    expect(getAiModelId("fast", emptyEnv)).toBe("claude-haiku-5-5");
    expect(getAiModelId("strong", emptyEnv)).toBe("claude-sonnet-5-5");
    expect(getAiModelId("stt", emptyEnv)).toBe("whisper-large-v3-turbo");
    expect(getAiStatus(emptyEnv)).toEqual({
      configured: false,
      sttConfigured: false,
      identityDocumentsAllowed: false,
      models: {
        fast: "claude-haiku-5-5",
        strong: "claude-sonnet-5-5",
        stt: "whisper-large-v3-turbo",
      },
    });

    await expect(
      generateAiText({ feature: "test", prompt: "Bonjour", env: emptyEnv }),
    ).rejects.toMatchObject({ code: "notConfigured" });

    expect(getAiModelId("fast", { ...emptyEnv, AI_FAST_MODEL: "claude-haiku-4-5" })).toBe("claude-haiku-4-5");
    expect(getAiModelId("strong", { ...emptyEnv, AI_STRONG_MODEL: "claude-sonnet-4-5" })).toBe("claude-sonnet-4-5");
    expect(isAiConfigured({ ...emptyEnv, ANTHROPIC_API_KEY: "sk-ant-test" })).toBe(true);
  });

  it("places stable system instructions first with Anthropic cacheControl and supports multimodal PDF + image inputs", async () => {
    const messages: ModelMessage[] = [
      {
        role: "user",
        content: [
          { type: "text", text: "Extract university details from this document." },
          { type: "file", data: new Uint8Array([37, 80, 68, 70]), mediaType: "application/pdf" },
          { type: "file", data: new Uint8Array([137, 80, 78, 71]), mediaType: "image/png" },
        ],
      },
    ];

    const built = buildModelPromptMessages({
      system: "You are a Tunisian study-abroad agency assistant.",
      messages,
    });
    expect(built.messages).toHaveLength(1);
    expect(built.instructions).toMatchObject({
      role: "system",
      providerOptions: { anthropic: { cacheControl: { type: "ephemeral" } } },
    });

    const fakeClaude = createFakeLanguageModel({
      modelId: "claude-sonnet-5-5",
      responses: [
        {
          type: "text",
          text: "University admission confirmed.",
          inputTokens: 400,
          cacheReadTokens: 1200,
          cacheWriteTokens: 200,
          outputTokens: 60,
        },
      ],
    });

    const result = await generateAiText({
      feature: "doc_extract",
      role: "strong",
      system: "You are a Tunisian study-abroad agency assistant.",
      messages,
      modelOverride: fakeClaude,
    });

    expect(result.text).toBe("University admission confirmed.");
    expect(result.cachedTokens).toBe(1200);
    expect(result.inputTokens).toBe(1800);
    expect(result.outputTokens).toBe(60);
    expect(result.costUsd).toBeGreaterThan(0);
    expect(fakeClaude.doGenerateCalls[0]?.prompt[0]).toMatchObject({
      role: "system",
      providerOptions: { anthropic: { cacheControl: { type: "ephemeral" } } },
    });
  });

  it("supports tool calling, structured output, JSON mode + Zod fallback, and STT without network", async () => {
    expect(getModelCapabilities("claude-sonnet-5-5")).toMatchObject({
      supportsToolCalling: true,
      supportsStructuredOutput: true,
      supportsPdfAndImage: true,
      supportsPromptCaching: true,
    });
    expect(getModelCapabilities("fake/json-only-model").supportsStructuredOutput).toBe(false);

    const toolFake = createFakeLanguageModel({
      modelId: "claude-haiku-5-5",
      responses: [
        {
          type: "tool-call",
          toolCallId: "call-1",
          toolName: "lookupStudent",
          input: JSON.stringify({ name: "Seif" }),
          inputTokens: 100,
          outputTokens: 50,
        },
        { type: "text", text: "Seif has 1 missing document.", inputTokens: 200, outputTokens: 90 },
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
    expect(textResult.inputTokens).toBe(300);

    const schema = z.object({ summary: z.string().min(1), urgency: z.enum(["low", "medium", "high"]) });
    const structuredModel = createFakeLanguageModel({
      modelId: "claude-haiku-5-5",
      responses: [{ type: "text", text: JSON.stringify({ summary: "Campus France", urgency: "high" }) }],
    });
    const structuredRes = await generateAiStructured({
      feature: "summary",
      prompt: "Summarize",
      schema,
      modelOverride: structuredModel,
    });
    expect(structuredRes.mode).toBe("structured_output");

    const jsonOnlyModel = createFakeLanguageModel({
      modelId: "fake/json-only-model",
      responses: [{ type: "text", text: "```json\n{\"summary\":\"Visa\",\"urgency\":\"medium\"}\n```" }],
    });
    const jsonFallbackRes = await generateAiStructured({
      feature: "summary",
      prompt: "Summarize",
      schema,
      modelOverride: jsonOnlyModel,
    });
    expect(jsonFallbackRes.mode).toBe("json_mode");

    const badJsonModel = createFakeLanguageModel({
      modelId: "fake/json-only-model",
      responses: [{ type: "text", text: JSON.stringify({ summary: "", urgency: "urgent" }) }],
    });
    await expect(generateAiStructured({ feature: "summary", prompt: "Bad", schema, modelOverride: badJsonModel })).rejects.toMatchObject({ code: "invalidModelOutput" });

    const sttModel = createFakeTranscriptionModel({ text: "Prépare une réponse pour Seif", language: "fr" });
    const sttRes = await transcribeAiAudio({ feature: "stt", audio: new Uint8Array([1, 2, 3]), mediaType: "audio/webm", modelOverride: sttModel });
    expect(sttRes.text).toBe("Prépare une réponse pour Seif");
  });

  it("retries 429 rate limits with backoff, queues work in FIFO order, and has localized pause copy", async () => {
    const delays: number[] = [];
    const queue = createAiWorkQueue();
    const order: string[] = [];
    const recovering = createFakeLanguageModel({ failWith429Times: 2, responses: [{ type: "text", text: "Recovered" }] });

    const p1 = generateAiText({
      feature: "summary",
      prompt: "first",
      modelOverride: recovering,
      retryPolicy: { queue, maxRetries: 3, baseDelayMs: 100, maxDelayMs: 1000, random: () => 0.5, sleep: async (ms) => { delays.push(ms); } },
    }).then((r) => { order.push("p1"); return r; });

    const p2 = generateAiText({
      feature: "summary",
      prompt: "second",
      modelOverride: createFakeLanguageModel({ responses: [{ type: "text", text: "Second" }] }),
      retryPolicy: { queue },
    }).then((r) => { order.push("p2"); return r; });

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1.text).toBe("Recovered");
    expect(r2.text).toBe("Second");
    expect(order).toEqual(["p1", "p2"]);
    expect(delays).toHaveLength(2);
    expect(calculateBackoffDelayMs(1, { baseDelayMs: 100, maxDelayMs: 1000, random: () => 0 })).toBe(200);

    await expect(
      generateAiText({
        feature: "chat",
        prompt: "fail 429",
        modelOverride: createFakeLanguageModel({ failWith429Times: 10, responses: [{ type: "text", text: "x" }] }),
        retryPolicy: { queue, maxRetries: 2, baseDelayMs: 10, sleep: async () => {} },
      }),
    ).rejects.toBeInstanceOf(AiRateLimitedError);

    expect(fr.ai.errors.budgetPaused).toBe("IA en pause : budget mensuel atteint");
    expect(en.ai.errors.budgetPaused).toBe("AI paused: monthly budget reached");
    expect(ar.ai.errors.budgetPaused.length).toBeGreaterThan(5);
    expect(fr.aiUsage.banner.paused).toBe("IA en pause : budget mensuel atteint");
    expect(en.aiUsage.banner.paused).toBe("AI paused: monthly budget reached");
    expect(ar.aiUsage.banner.paused.length).toBeGreaterThan(5);
  });
});
