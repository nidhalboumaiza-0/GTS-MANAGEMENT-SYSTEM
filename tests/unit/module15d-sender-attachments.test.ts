import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  needsManualAttachmentReview,
  readAllowedEmailAttachments,
} from "@/features/emails/ai/attachment-reader";
import { classifyMatchedEmail } from "@/features/emails/ai/classifier";
import { normalizeSafeProposedChanges } from "@/features/emails/ai/normalize-proposals";
import {
  classifyEmailSender,
  maskIban,
  maskIbansInText,
} from "@/features/emails/ai/sender-class";

const PAYMENT_JSON_RESPONSE = JSON.stringify({
  type: "payment_requested",
  confidence: 0.94,
  hasDoubt: false,
  summary: "Frais d'inscription demandés (450 EUR) sur IBAN FR76 3000 6000 0112 3456 7890 189.",
  urgency: "high",
  language: "fr",
  extracted: {
    universityName: "Université de Lyon",
    programName: "Master CS",
    amountMinor: 45000,
    currency: "EUR",
    deadline: "2027-01-15",
    documentsList: [],
    referenceNumber: "INV-2027-01",
  },
  proposedChanges: [],
});

describe("Module 15D: sender-aware attachment reading & IBAN masking", () => {
  it("classifies organisation vs personal senders accurately", () => {
    expect(classifyEmailSender({ sender: "admissions@univ-lyon.fr" })).toBe("organisation");
    expect(classifyEmailSender({ sender: "noreply@campusfrance.org" })).toBe("organisation");
    expect(classifyEmailSender({ sender: "info@vfsglobal.com" })).toBe("organisation");
    expect(classifyEmailSender({ sender: "visa@tlscontact.com" })).toBe("organisation");
    expect(classifyEmailSender({ sender: "info@daad.de" })).toBe("organisation");
    expect(classifyEmailSender({ sender: "admissions@univ.edu.fr", knownUniversityDomains: ["univ.edu.fr"] })).toBe("organisation");

    expect(classifyEmailSender({ sender: "student@univ-lyon.fr", studentEmails: ["student@univ-lyon.fr"] })).toBe("personal");
    expect(classifyEmailSender({ sender: "sara.ben@gmail.com" })).toBe("personal");
    expect(classifyEmailSender({ sender: "user@topnet.tn" })).toBe("personal");
    expect(classifyEmailSender({ sender: "ali@etudiant.utm.tn" })).toBe("personal");
    expect(classifyEmailSender({ sender: "forward@agency-inbox.com", inboxDomain: "agency-inbox.com" })).toBe("personal");
  });

  it("allows university scan001.pdf and facture_2027.pdf, blocks Passport_scan.jpg, and masks IBAN in summary", async () => {
    const fakePdf = new TextEncoder().encode("%PDF-1.4 University invoice 450 EUR");
    const senderClass = classifyEmailSender({ sender: "finance@univ-lyon.fr" });
    expect(senderClass).toBe("organisation");

    const res = await readAllowedEmailAttachments({
      attachments: [
        { name: "scan001.pdf", contentType: "application/pdf", size: 2048, part: "att-1" },
        { name: "facture_2027.pdf", contentType: "application/pdf", size: 2048, part: "att-2" },
        { name: "Passport_scan.jpg", contentType: "image/jpeg", size: 2048, part: "att-3" },
      ],
      bodyText: "Veuillez trouver la facture ci-jointe.",
      isRestricted: false,
      imapUid: 99,
      senderClass,
      fetcher: async () => fakePdf,
    });

    expect(res.fileParts.map((p) => p.filename)).toEqual(["scan001.pdf", "facture_2027.pdf"]);
    expect(res.meta.skipped).toEqual([{ name: "Passport_scan.jpg", reason: "sensitive_filename" }]);
    expect(res.meta.senderClass).toBe("organisation");

    const model = new MockLanguageModelV4({
      provider: "anthropic-fake",
      modelId: "fake/payment",
      doGenerate: async () => ({
        content: [{ type: "text", text: PAYMENT_JSON_RESPONSE }],
        finishReason: { unified: "stop", raw: "end_turn" },
        usage: {
          inputTokens: { total: 20, noCache: 20, cacheRead: 0, cacheWrite: 0 },
          outputTokens: { total: 10, text: 10, reasoning: 0 },
        },
        warnings: [],
      }),
    });

    const classified = await classifyMatchedEmail({
      context: {
        emailId: "e-pay",
        subject: "Facture 2027",
        bodyText: "Ci-joint facture.",
        sender: "finance@univ-lyon.fr",
        senderName: null,
        receivedAt: "2026-12-20T00:00:00Z",
        isRestricted: false,
        studentFirstName: "Lina",
        hasVisaFile: false,
        applications: [{ id: "app-1", universityName: "Université de Lyon", programName: "Master CS", status: "accepted" }],
        attachmentFileParts: res.fileParts,
      },
      fastModelOverride: model,
      skipBudgetCheck: true,
    });

    const proposals = normalizeSafeProposedChanges({
      classification: classified.classification,
      applications: [{ id: "app-1", universityName: "Université de Lyon", status: "accepted" }],
      defaultApplicationId: "app-1",
      hasVisaFile: false,
    });
    expect(proposals).toHaveLength(1);
    expect(proposals[0].kind).toBe("task_payment");
    expect(proposals[0].amountMinor).toBe(45000);
    expect(proposals[0].currency).toBe("EUR");

    const maskedSummary = maskIbansInText(classified.classification.summary);
    expect(maskedSummary).not.toContain("FR76 3000 6000 0112 3456 7890 189");
    expect(maskedSummary).toContain("0189");
    expect(maskIban("TN59 1000 6035 1835 9847 8831")).toBe("********************8831");
  });

  it("blocks student facture.pdf with manual review trigger and skips gmail document.pdf", async () => {
    const studentSenderClass = classifyEmailSender({
      sender: "sara.student@example.org",
      studentEmails: ["sara.student@example.org"],
    });
    expect(studentSenderClass).toBe("personal");

    const stuRes = await readAllowedEmailAttachments({
      attachments: [{ name: "facture.pdf", contentType: "application/pdf", size: 1024, part: "att-1" }],
      bodyText: "Here is my invoice.",
      isRestricted: false,
      imapUid: 10,
      senderClass: studentSenderClass,
      fetcher: async () => new Uint8Array([1, 2, 3]),
    });
    expect(stuRes.fileParts).toHaveLength(0);
    expect(stuRes.meta.skipped).toEqual([{ name: "facture.pdf", reason: "sensitive_filename" }]);
    expect(
      needsManualAttachmentReview({ meta: stuRes.meta, senderClass: studentSenderClass, emailCategory: "info" }),
    ).toBe(true);

    const gmailSenderClass = classifyEmailSender({ sender: "parent@gmail.com" });
    expect(gmailSenderClass).toBe("personal");

    const gmailRes = await readAllowedEmailAttachments({
      attachments: [{ name: "document.pdf", contentType: "application/pdf", size: 1024, part: "att-2" }],
      bodyText: "Attached document.",
      isRestricted: false,
      imapUid: 11,
      senderClass: gmailSenderClass,
      fetcher: async () => new Uint8Array([1, 2, 3]),
    });
    expect(gmailRes.fileParts).toHaveLength(0);
    expect(gmailRes.meta.skipped).toEqual([{ name: "document.pdf", reason: "not_decision_document" }]);
  });
});
