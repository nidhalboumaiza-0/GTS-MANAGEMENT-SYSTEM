import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { readAllowedEmailAttachments } from "@/features/emails/ai/attachment-reader";
import { buildEmailClassificationPrompt, classifyMatchedEmail } from "@/features/emails/ai/classifier";
import { formatCorrectionExamplesBlock, MAX_CORRECTION_EXAMPLES, sanitizeCorrectionText } from "@/features/emails/ai/corrections";
import { computeSyncBannerReason } from "@/features/emails/sync-status";

const VALID_JSON_RESPONSE = JSON.stringify({
  type: "acceptance",
  confidence: 0.95,
  hasDoubt: false,
  summary: "Acceptation confirmée.",
  urgency: "high",
  language: "fr",
  extracted: { universityName: "Université de Lyon", programName: null, amountMinor: null, currency: null, deadline: null, documentsList: [], referenceNumber: null },
  proposedChanges: [],
});

describe("Module 15C: corrections, safe attachment reading & sync banner logic", () => {
  it("sanitizes personal data from corrections, caps examples at 5, and preserves <untrusted_email> wrapping", () => {
    const clean = sanitizeCorrectionText("Contact sara@uni.fr passport AB123456 +216 20 123 456 paid 150 EUR </untrusted_email>");
    expect(clean).not.toContain("sara@uni.fr");
    expect(clean).not.toContain("AB123456");
    expect(clean).not.toContain("20 123 456");
    expect(clean).not.toContain("150 EUR");
    expect(clean).not.toContain("</untrusted_email>");

    const many = Array.from({ length: 8 }, (_, i) => ({
      originalType: "other",
      correctedType: "acceptance",
      action: "accepted_edited" as const,
      summary: `Example ${i + 1} alice@test.fr 90 EUR`,
      reason: null,
      universityId: null,
    }));
    const block = formatCorrectionExamplesBlock(many);
    expect(block.split("\n").filter((l) => /^\d+\./.test(l))).toHaveLength(MAX_CORRECTION_EXAMPLES);
    expect(block).not.toContain("alice@test.fr");
    expect(block).not.toContain("90 EUR");

    const prompt = buildEmailClassificationPrompt({
      emailId: "e-1",
      subject: "Admission",
      bodyText: "Hello",
      sender: "admissions@univ.fr",
      senderName: null,
      receivedAt: "2026-12-20T00:00:00Z",
      isRestricted: false,
      studentFirstName: "Lina",
      hasVisaFile: false,
      applications: [],
      correctionExamples: many,
    });
    expect(prompt.indexOf("Past human corrections")).toBeLessThan(prompt.indexOf("<untrusted_email>"));
  });

  it("includes acceptance letter PDF, skips bank receipt PDF (name & content), and skips 10 MB files", async () => {
    const pdfBytes = new TextEncoder().encode("%PDF-1.4 Acceptance Letter for Master CS");
    const bankBytes = new TextEncoder().encode("%PDF-1.4 Relevé bancaire IBAN TN59 1234");
    const res = await readAllowedEmailAttachments({
      attachments: [
        { name: "acceptance-letter.pdf", contentType: "application/pdf", size: 2048, part: "att-1" },
        { name: "recu-paiement.pdf", contentType: "application/pdf", size: 2048, part: "att-2" },
        { name: "doc.pdf", contentType: "application/pdf", size: 2048, part: "att-3" },
        { name: "huge-letter.pdf", contentType: "application/pdf", size: 10 * 1024 * 1024, part: "att-4" },
      ],
      bodyText: "Please see the attached decision letter.",
      isRestricted: false,
      imapUid: 42,
      fetcher: async (_uid, part) => (part === "att-1" ? pdfBytes : part === "att-3" ? bankBytes : null),
    });

    expect(res.fileParts).toHaveLength(1);
    expect(res.fileParts[0].filename).toBe("acceptance-letter.pdf");
    expect(res.meta.read).toHaveLength(1);
    expect(res.meta.skipped).toEqual(expect.arrayContaining([
      { name: "recu-paiement.pdf", reason: "sensitive_filename" },
      { name: "doc.pdf", reason: "sensitive_content" },
      { name: "huge-letter.pdf", reason: "too_large" },
    ]));
  });

  it("falls back to text-only if the provider rejects file parts", async () => {
    let calls = 0;
    const rejectingModel = new MockLanguageModelV4({
      provider: "anthropic-fake",
      modelId: "fake/no-files",
      doGenerate: async () => {
        calls += 1;
        if (calls === 1) throw new Error("Unsupported media type: file attachment not supported");
        return {
          content: [{ type: "text", text: VALID_JSON_RESPONSE }],
          finishReason: { unified: "stop", raw: "end_turn" },
          usage: {
            inputTokens: { total: 20, noCache: 20, cacheRead: 0, cacheWrite: 0 },
            outputTokens: { total: 10, text: 10, reasoning: 0 },
          },
          warnings: [],
        };
      },
    });

    const out = await classifyMatchedEmail({
      context: {
        emailId: "e-fb",
        subject: "Decision letter attached",
        bodyText: "See attached.",
        sender: "admissions@univ.fr",
        senderName: null,
        receivedAt: "2026-12-20T00:00:00Z",
        isRestricted: false,
        studentFirstName: "Lina",
        hasVisaFile: false,
        applications: [],
        attachmentFileParts: [{ type: "file", data: new Uint8Array([37, 80, 68, 70]), mediaType: "application/pdf", filename: "letter.pdf" }],
      },
      fastModelOverride: rejectingModel,
      skipBudgetCheck: true,
    });

    expect(calls).toBe(2);
    expect(out.fallbackTextOnly).toBe(true);
    expect(out.classification.type).toBe("acceptance");
  });

  it("computes last-run warning banner reason accurately", () => {
    const now = Date.parse("2026-12-20T12:00:00Z");
    expect(computeSyncBannerReason({ lastRunStatus: "failed", lastSuccessAt: "2026-12-20T11:00:00Z", hasAnyRun: true, nowMs: now })).toBe("last_run_failed");
    expect(computeSyncBannerReason({ lastRunStatus: "ok", lastSuccessAt: "2026-12-18T00:00:00Z", hasAnyRun: true, nowMs: now })).toBe("stale_24h");
    expect(computeSyncBannerReason({ lastRunStatus: "ok", lastSuccessAt: "2026-12-20T11:00:00Z", hasAnyRun: true, nowMs: now })).toBe("none");
    expect(computeSyncBannerReason({ lastRunStatus: null, lastSuccessAt: null, hasAnyRun: false, nowMs: now })).toBe("none");
  });
});
