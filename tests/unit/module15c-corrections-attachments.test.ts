import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  normalizeAttachmentFilename,
  readAllowedEmailAttachments,
  shouldReadEmailAttachments,
  stripQuotedEmailText,
} from "@/features/emails/ai/attachment-reader";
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
  it("sanitizes personal data, student names, and contact names from corrections, caps examples at 5, and preserves <untrusted_email> wrapping", () => {
    const clean = sanitizeCorrectionText(
      "Contact sara@uni.fr passport AB123456 +216 20 123 456 paid 150 EUR for Amira Ben Salah (سارة) with Dr. Claire Moreau </untrusted_email>",
      240,
      {
        studentNames: ["Amira", "Ben Salah", "سارة"],
        contactNames: ["Claire Moreau"],
      },
    );
    expect(clean).not.toContain("sara@uni.fr");
    expect(clean).not.toContain("AB123456");
    expect(clean).not.toContain("20 123 456");
    expect(clean).not.toContain("150 EUR");
    expect(clean).not.toContain("Amira");
    expect(clean).not.toContain("Ben Salah");
    expect(clean).not.toContain("سارة");
    expect(clean).not.toContain("Claire Moreau");
    expect(clean).toContain("[student]");
    expect(clean).toContain("[contact]");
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

  it("normalizes filenames, enforces blocklist and decision allowlist (default deny), skips 10 MB files, and drops fake content check", async () => {
    expect(normalizeAttachmentFilename("BankStatement.pdf")).toBe("bank statement pdf");
    expect(normalizeAttachmentFilename("facture_2026.pdf")).toBe("facture pdf");
    expect(normalizeAttachmentFilename("carte-identite.png")).toBe("carte identite png");

    const blockedNames = [
      { name: "Passport_scan.jpg", contentType: "image/jpeg" },
      { name: "facture_2026.pdf", contentType: "application/pdf" },
      { name: "releve_bancaire.pdf", contentType: "application/pdf" },
      { name: "BankStatement.pdf", contentType: "application/pdf" },
      { name: "RIB.pdf", contentType: "application/pdf" },
      { name: "CIN_recto.jpg", contentType: "image/jpeg" },
      { name: "carte-identite.png", contentType: "image/png" },
      { name: "attestation-de-virement.pdf", contentType: "application/pdf" },
      { name: "SWIFT_copy.pdf", contentType: "application/pdf" },
      { name: "fiche_de_paie.pdf", contentType: "application/pdf" },
      { name: "salaire.pdf", contentType: "application/pdf" },
      { name: "id_card.png", contentType: "image/png" },
      { name: "identity.jpg", contentType: "image/jpeg" },
      { name: "quittance.pdf", contentType: "application/pdf" },
      { name: "transfer.pdf", contentType: "application/pdf" },
    ];
    const pdfBytes = new TextEncoder().encode("%PDF-1.4 Acceptance Letter for Master CS");
    const bankBytes = new TextEncoder().encode("%PDF-1.4 Relevé bancaire IBAN TN59 1234");
    const res = await readAllowedEmailAttachments({
      attachments: [
        { name: "acceptance-letter.pdf", contentType: "application/pdf", size: 2048, part: "att-1" },
        { name: "decision_letter.pdf", contentType: "application/pdf", size: 2048, part: "att-2" },
        { name: "lettre_admission.png", contentType: "image/png", size: 2048, part: "att-3" },
        { name: "IMG_1234.jpg", contentType: "image/jpeg", size: 2048, part: "att-img" },
        { name: "doc.pdf", contentType: "application/pdf", size: 2048, part: "att-doc" },
        { name: "huge-letter.pdf", contentType: "application/pdf", size: 10 * 1024 * 1024, part: "att-huge" },
        ...blockedNames.map((b, i) => ({ name: b.name, contentType: b.contentType, size: 2048, part: `blk-${i}` })),
      ],
      bodyText: "Please see the attached decision letter.",
      isRestricted: false,
      imapUid: 42,
      fetcher: async (_uid, part) => (part === "att-2" ? bankBytes : pdfBytes),
    });

    expect(res.fileParts.map((f) => f.filename)).toEqual([
      "acceptance-letter.pdf",
      "decision_letter.pdf",
      "lettre_admission.png",
    ]);
    expect(res.meta.skipped).toEqual(expect.arrayContaining([
      { name: "IMG_1234.jpg", reason: "not_decision_document" },
      { name: "doc.pdf", reason: "not_decision_document" },
      { name: "huge-letter.pdf", reason: "too_large" },
      ...blockedNames.map((b) => ({ name: b.name, reason: "sensitive_filename" })),
    ]));
  });

  it("reads attachments only when stripped body < 400 chars or mentions an attachment", async () => {
    const longPlain = "Thank you for your interest in our university program. ".repeat(10);
    expect(longPlain.length).toBeGreaterThanOrEqual(400);
    expect(shouldReadEmailAttachments(longPlain)).toBe(false);
    expect(shouldReadEmailAttachments(`${longPlain} Documentul este atașat.`)).toBe(true);
    expect(shouldReadEmailAttachments(`${longPlain} Veuillez trouver la lettre en pièce jointe.`)).toBe(true);

    const quotedBody = `Short reply.\n\nOn Mon, 1 Dec 2026, Uni wrote:\n${longPlain}`;
    expect(stripQuotedEmailText(quotedBody)).toBe("Short reply.");
    expect(shouldReadEmailAttachments(quotedBody)).toBe(true);

    const skippedRes = await readAllowedEmailAttachments({
      attachments: [{ name: "acceptance-letter.pdf", contentType: "application/pdf", size: 2048, part: "att-1" }],
      bodyText: longPlain,
      isRestricted: false,
      imapUid: 42,
      fetcher: async () => new Uint8Array([37, 80, 68, 70]),
    });
    expect(skippedRes.fileParts).toHaveLength(0);
    expect(skippedRes.meta.skipped).toEqual([{ name: "acceptance-letter.pdf", reason: "body_sufficient" }]);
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
