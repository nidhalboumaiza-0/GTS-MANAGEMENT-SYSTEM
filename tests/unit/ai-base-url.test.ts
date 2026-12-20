import { describe, expect, it, vi } from "vitest";

const { createAnthropicSpy } = vi.hoisted(() => ({
  createAnthropicSpy: vi.fn(() => {
    return (modelId: string) => ({
      specificationVersion: "v3",
      provider: "anthropic.messages",
      modelId,
      supportedUrls: {},
      doGenerate: vi.fn(async () => ({
        content: [{ type: "text", text: "ok" }],
        finishReason: { unified: "stop", raw: "end_turn" },
        usage: {
          inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
          outputTokens: { total: 5, text: 5, reasoning: 0 },
        },
        warnings: [],
      })),
      doStream: vi.fn(),
    });
  }),
}));

vi.mock("server-only", () => ({}));
vi.mock("@ai-sdk/anthropic", () => ({ createAnthropic: createAnthropicSpy }));

import { generateAiText } from "@/lib/ai";
import { getAnthropicBaseUrl } from "@/lib/ai/env";

describe("ANTHROPIC_BASE_URL support", () => {
  it("passes baseURL to createAnthropic when ANTHROPIC_BASE_URL is set, and omits it otherwise", async () => {
    expect(getAnthropicBaseUrl({ ANTHROPIC_BASE_URL: "  https://openrouter.ai/api  " })).toBe(
      "https://openrouter.ai/api",
    );
    expect(getAnthropicBaseUrl({ ANTHROPIC_BASE_URL: "   " })).toBeNull();

    createAnthropicSpy.mockClear();
    await generateAiText({
      feature: "test_base_url",
      role: "fast",
      prompt: "hi",
      env: {
        ANTHROPIC_API_KEY: "test-key",
        ANTHROPIC_BASE_URL: "https://openrouter.ai/api",
        AI_FAST_MODEL: "z-ai/glm-5.3:free",
      },
    });
    expect(createAnthropicSpy).toHaveBeenCalledWith({
      apiKey: "test-key",
      baseURL: "https://openrouter.ai/api",
    });

    createAnthropicSpy.mockClear();
    await generateAiText({
      feature: "test_no_base_url",
      role: "fast",
      prompt: "hi",
      env: {
        ANTHROPIC_API_KEY: "test-key",
        ANTHROPIC_BASE_URL: "",
        AI_FAST_MODEL: "claude-haiku-5-5",
      },
    });
    expect(createAnthropicSpy).toHaveBeenCalledWith({
      apiKey: "test-key",
      baseURL: undefined,
    });
  });
});
