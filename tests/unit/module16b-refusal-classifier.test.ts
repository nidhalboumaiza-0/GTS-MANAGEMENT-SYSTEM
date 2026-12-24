import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { classifyMatchedEmail } from "@/features/emails/ai/classifier";
import { emailClassificationSchema } from "@/features/emails/ai/schemas";
import { createFakeLanguageModel } from "@/lib/ai";

const BASE_CONTEXT = {
  emailId: "e-ref-1",
  subject: "Décision d'admission",
  bodyText: "Votre candidature n'a pas été retenue.",
  sender: "admissions@univ-example.fr",
  senderName: "Admissions",
  receivedAt: "2027-04-01T10:00:00Z",
  isRestricted: false,
  studentFirstName: "Amine",
  hasVisaFile: false,
  applications: [{ id: "11111111-1111-4111-8111-111111111111", universityName: "Univ Example", programName: "Master", status: "submitted" }],
};

describe("Module 16B: refusal reason extraction", () => {
  it("keeps refusalReasonCategory null when the email does not state a reason", async () => {
    const fakeFast = createFakeLanguageModel({
      modelId: "fake/haiku",
      responses: [{
        type: "text",
        text: JSON.stringify({
          type: "refusal",
          confidence: 0.95,
          hasDoubt: false,
          summary: "Refus reçu sans motif précisé.",
          urgency: "high",
          refusalReasonCategory: null,
          refusalReason: null,
          language: "fr",
          extracted: { universityName: "Univ Example", programName: "Master", amountMinor: null, currency: null, deadline: null, documentsList: [], referenceNumber: null },
          proposedChanges: [],
        }),
      }],
    });
    const res = await classifyMatchedEmail({ context: BASE_CONTEXT, fastModelOverride: fakeFast, skipBudgetCheck: true });
    expect(res.classification.type).toBe("refusal");
    expect(res.classification.refusalReasonCategory).toBeNull();
    expect(res.classification.refusalReason).toBeNull();
  });

  it("accepts valid refusal reason categories and rejects unknown ones", () => {
    const valid = emailClassificationSchema.safeParse({
      type: "refusal",
      confidence: 0.92,
      summary: "Refus pour niveau de langue insuffisant.",
      refusalReasonCategory: "language_level",
      refusalReason: "Niveau C1 exigé",
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.refusalReasonCategory).toBe("language_level");
    }

    const invalid = emailClassificationSchema.safeParse({
      type: "refusal",
      confidence: 0.92,
      summary: "Refus.",
      refusalReasonCategory: "invented_reason",
    });
    expect(invalid.success).toBe(false);
  });
});
