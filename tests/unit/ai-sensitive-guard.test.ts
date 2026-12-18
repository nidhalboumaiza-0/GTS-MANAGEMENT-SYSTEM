import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("server-only", () => ({}));

import {
  AiFoundationError,
  AiSensitiveDataError,
  assertSafeForAi,
  createFakeLanguageModel,
  filterSafeDocumentsForAi,
  generateAiStructured,
  generateAiText,
} from "@/lib/ai";

describe("Module 13: Rule 22 sensitive-data AI guard", () => {
  it("strips is_sensitive documents cleanly while keeping ordinary documents", () => {
    const filtered = filterSafeDocumentsForAi([
      { code: "income_declaration", isSensitive: true },
      { code: "bank_statement", is_sensitive: true },
      { code: "blocked_account", isSensitive: true },
      { code: "scholarship_letter", isSensitive: true },
      { code: "passport", isSensitive: false },
      { code: "licence_diploma", isSensitive: false },
    ]);

    expect(filtered).toEqual([
      { code: "passport", isSensitive: false },
      { code: "licence_diploma", isSensitive: false },
    ]);
  });

  it("blocks financial documents, restricted emails, credentials, and fee receipts before calling any model", async () => {
    const spyModel = createFakeLanguageModel({
      responses: [{ type: "text", text: JSON.stringify({ summary: "blocked" }) }],
    });

    await expect(
      generateAiText({
        feature: "chat",
        prompt: "Check docs",
        documents: [{ code: "bank_statement", isSensitive: true }],
        modelOverride: spyModel,
      }),
    ).rejects.toBeInstanceOf(AiSensitiveDataError);

    await expect(
      generateAiStructured({
        feature: "summary",
        prompt: "Your verification code is 123456",
        isRestricted: true,
        schema: z.object({ summary: z.string() }),
        modelOverride: spyModel,
      }),
    ).rejects.toBeInstanceOf(AiSensitiveDataError);

    expect(() =>
      assertSafeForAi({
        data: { applicationEmailPassword: "secret-gmail-password" },
      }),
    ).toThrow(AiSensitiveDataError);

    expect(() =>
      assertSafeForAi({
        data: { student_credentials: { email: "a@b.tn", encrypted_password: "abc" } },
      }),
    ).toThrow(AiSensitiveDataError);

    expect(() =>
      assertSafeForAi({
        documents: [{ storagePath: "stu-1/fees/fee-1/receipt.pdf" }],
      }),
    ).toThrow(AiFoundationError);

    expect(() =>
      assertSafeForAi({
        data: { student: { photoPath: "stu-1/photo/abc.webp" } },
      }),
    ).toThrow(AiSensitiveDataError);

    expect(() =>
      assertSafeForAi({
        documents: [{ storagePath: "stu-1/photo/abc.webp" }],
      }),
    ).toThrow(AiSensitiveDataError);

    expect(spyModel.doGenerateCalls).toHaveLength(0);
  });

  it("blocks accidental leakage of active server secret env values including ANTHROPIC_API_KEY", () => {
    const prevGroq = process.env.GROQ_API_KEY;
    const prevAnthropic = process.env.ANTHROPIC_API_KEY;
    process.env.GROQ_API_KEY = "gsk_test_secret_value_1234567890";
    process.env.ANTHROPIC_API_KEY = "sk-ant-test-secret-value-1234567890";
    try {
      expect(() =>
        assertSafeForAi({
          data: { prompt: "Leak gsk_test_secret_value_1234567890 here" },
        }),
      ).toThrow(AiSensitiveDataError);
      expect(() =>
        assertSafeForAi({
          data: { prompt: "Leak sk-ant-test-secret-value-1234567890 here" },
        }),
      ).toThrow(AiSensitiveDataError);
    } finally {
      if (prevGroq === undefined) delete process.env.GROQ_API_KEY;
      else process.env.GROQ_API_KEY = prevGroq;
      if (prevAnthropic === undefined) delete process.env.ANTHROPIC_API_KEY;
      else process.env.ANTHROPIC_API_KEY = prevAnthropic;
    }
  });
});
