import "server-only";
import { APICallError } from "ai";
import { MockLanguageModelV4, MockTranscriptionModelV4 } from "ai/test";

export type FakeLanguageStep =
  | {
      type: "text";
      text: string;
      inputTokens?: number;
      outputTokens?: number;
      cacheReadTokens?: number;
      cacheWriteTokens?: number;
    }
  | {
      type: "tool-call";
      toolCallId: string;
      toolName: string;
      input: string;
      inputTokens?: number;
      outputTokens?: number;
      cacheReadTokens?: number;
      cacheWriteTokens?: number;
    };

export interface FakeLanguageModelOptions {
  modelId?: string;
  responses: FakeLanguageStep[];
  failWith429Times?: number;
}

function makeFakeUsage(step: FakeLanguageStep) {
  const noCache = step.inputTokens ?? 12;
  const cacheRead = step.cacheReadTokens ?? 0;
  const cacheWrite = step.cacheWriteTokens ?? 0;
  const outputTotal = step.outputTokens ?? 8;
  return {
    inputTokens: {
      total: noCache + cacheRead + cacheWrite,
      noCache,
      cacheRead,
      cacheWrite,
    },
    outputTokens: {
      total: outputTotal,
      text: outputTotal,
      reasoning: 0,
    },
  };
}

function buildRateLimitError(url: string): APICallError {
  return new APICallError({
    message: "429 Too Many Requests",
    url,
    requestBodyValues: {},
    statusCode: 429,
    responseHeaders: { "retry-after-ms": "1" },
    isRetryable: true,
  });
}

export function createFakeLanguageModel(
  opts: FakeLanguageModelOptions,
): MockLanguageModelV4 {
  let attempt = 0;
  let stepIndex = 0;
  const failLimit = opts.failWith429Times ?? 0;

  return new MockLanguageModelV4({
    provider: "anthropic-fake",
    modelId: opts.modelId ?? "fake/claude-haiku-5-5",
    doGenerate: async () => {
      attempt += 1;
      if (attempt <= failLimit) {
        throw buildRateLimitError("https://api.anthropic.com/v1/messages");
      }
      const step = opts.responses[Math.min(stepIndex, opts.responses.length - 1)];
      stepIndex += 1;
      if (step.type === "tool-call") {
        return {
          content: [
            {
              type: "tool-call" as const,
              toolCallId: step.toolCallId,
              toolName: step.toolName,
              input: step.input,
            },
          ],
          finishReason: { unified: "tool-calls" as const, raw: "tool_calls" },
          usage: makeFakeUsage(step),
          warnings: [],
        };
      }
      return {
        content: [{ type: "text" as const, text: step.text }],
        finishReason: { unified: "stop" as const, raw: "stop" },
        usage: makeFakeUsage(step),
        warnings: [],
      };
    },
  });
}

export function createFakeTranscriptionModel(opts: {
  modelId?: string;
  text: string;
  language?: string;
  durationInSeconds?: number;
  failWith429Times?: number;
}): MockTranscriptionModelV4 {
  let attempt = 0;
  const failLimit = opts.failWith429Times ?? 0;

  return new MockTranscriptionModelV4({
    provider: "groq-fake",
    modelId: opts.modelId ?? "fake/whisper-large-v3-turbo",
    doGenerate: async () => {
      attempt += 1;
      if (attempt <= failLimit) {
        throw buildRateLimitError("https://api.groq.com/openai/v1/audio/transcriptions");
      }
      return {
        text: opts.text,
        segments: [],
        language: opts.language,
        durationInSeconds: opts.durationInSeconds,
        warnings: [],
        response: {
          timestamp: new Date(),
          modelId: opts.modelId ?? "fake/whisper-large-v3-turbo",
        },
      };
    },
  });
}
