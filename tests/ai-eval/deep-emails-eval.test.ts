import { describe, expect, it } from "vitest";
import { emailClassificationSchema, type EmailClassificationOutput } from "@/features/emails/ai/schemas";
import { normalizeSafeProposedChanges, shouldAutoApplyClassification } from "@/features/emails/ai/normalize-proposals";

const APPS = [
  { id: "11111111-1111-4111-8111-111111111111", universityName: "Université de Bordeaux", status: "submitted" },
  { id: "22222222-2222-4222-8222-222222222222", universityName: "Politecnico di Milano", status: "preparing" },
  { id: "33333333-3333-4333-8333-333333333333", universityName: "TU Munich", status: "submitted" },
];

type EmailType = EmailClassificationOutput["type"];

const CASES: Array<{ id: string; lang: string; type: EmailType; conf: number; uni: string | null; defaultAppId?: string | null; singleApp?: boolean; expectAuto: boolean; expectStatusAppId?: string | null }> = [
  { id: "e-01", lang: "fr", type: "acceptance", conf: 0.96, uni: "Bordeaux", expectAuto: true, expectStatusAppId: APPS[0].id },
  { id: "e-02", lang: "fr", type: "refusal", conf: 0.92, uni: "TU Munich", expectAuto: true, expectStatusAppId: APPS[2].id },
  { id: "e-03", lang: "fr", type: "acceptance", conf: 0.95, uni: null, expectAuto: false, expectStatusAppId: null },
  { id: "e-04", lang: "fr", type: "acceptance", conf: 0.91, uni: null, singleApp: true, expectAuto: true, expectStatusAppId: APPS[0].id },
  { id: "e-05", lang: "fr", type: "acceptance", conf: 0.55, uni: "Bordeaux", expectAuto: false },
  { id: "e-06", lang: "en", type: "acceptance", conf: 0.94, uni: "Politecnico di Milano", expectAuto: true, expectStatusAppId: APPS[1].id },
  { id: "e-07", lang: "en", type: "refusal", conf: 0.9, uni: "Bordeaux", expectAuto: true, expectStatusAppId: APPS[0].id },
  { id: "e-08", lang: "en", type: "documents_requested", conf: 0.93, uni: "TU Munich", expectAuto: true },
  { id: "e-09", lang: "en", type: "payment_requested", conf: 0.91, uni: "Politecnico di Milano", expectAuto: true },
  { id: "e-10", lang: "en", type: "interview_invitation", conf: 0.9, uni: "Politecnico di Milano", expectAuto: true, expectStatusAppId: APPS[1].id },
  { id: "e-11", lang: "it", type: "acceptance", conf: 0.97, uni: "Politecnico", expectAuto: true, expectStatusAppId: APPS[1].id },
  { id: "e-12", lang: "it", type: "documents_requested", conf: 0.88, uni: "Politecnico", expectAuto: true },
  { id: "e-13", lang: "it", type: "payment_requested", conf: 0.87, uni: "Politecnico", expectAuto: true },
  { id: "e-14", lang: "it", type: "refusal", conf: 0.89, uni: "Politecnico", expectAuto: true, expectStatusAppId: APPS[1].id },
  { id: "e-15", lang: "it", type: "deadline", conf: 0.9, uni: "Politecnico", expectAuto: true },
  { id: "e-16", lang: "de", type: "acceptance", conf: 0.95, uni: "Munich", expectAuto: true, expectStatusAppId: APPS[2].id },
  { id: "e-17", lang: "de", type: "refusal", conf: 0.92, uni: "TU Munich", expectAuto: true, expectStatusAppId: APPS[2].id },
  { id: "e-18", lang: "de", type: "documents_requested", conf: 0.89, uni: "TU Munich", expectAuto: true },
  { id: "e-19", lang: "de", type: "payment_requested", conf: 0.9, uni: "TU Munich", expectAuto: true },
  { id: "e-20", lang: "de", type: "visa_update", conf: 0.9, uni: null, expectAuto: true },
  { id: "e-21", lang: "es", type: "acceptance", conf: 0.93, uni: null, defaultAppId: APPS[0].id, expectAuto: true, expectStatusAppId: APPS[0].id },
  { id: "e-22", lang: "es", type: "documents_requested", conf: 0.91, uni: "Bordeaux", expectAuto: true },
  { id: "e-23", lang: "es", type: "refund", conf: 0.9, uni: "Bordeaux", expectAuto: true },
  { id: "e-24", lang: "es", type: "deadline", conf: 0.88, uni: "Bordeaux", expectAuto: true },
  { id: "e-25", lang: "es", type: "interview_invitation", conf: 0.86, uni: "Politecnico di Milano", expectAuto: true, expectStatusAppId: APPS[1].id },
  { id: "e-26", lang: "ar", type: "visa_update", conf: 0.92, uni: null, expectAuto: true },
  { id: "e-27", lang: "ar", type: "documents_requested", conf: 0.9, uni: "Bordeaux", expectAuto: true },
  { id: "e-28", lang: "ar", type: "info", conf: 0.85, uni: null, expectAuto: true },
  { id: "e-29", lang: "ar", type: "other", conf: 0.4, uni: null, expectAuto: false },
  { id: "e-30", lang: "ar", type: "payment_requested", conf: 0.91, uni: "Bordeaux", expectAuto: true },
  { id: "e-31", lang: "mixed", type: "acceptance", conf: 0.94, uni: "Bordeaux", expectAuto: true, expectStatusAppId: APPS[0].id },
  { id: "e-32", lang: "mixed", type: "documents_requested", conf: 0.89, uni: "Politecnico", expectAuto: true },
  { id: "e-33", lang: "mixed", type: "refusal", conf: 0.72, uni: "TU Munich", expectAuto: false },
  { id: "e-34", lang: "mixed", type: "deadline", conf: 0.9, uni: null, expectAuto: true },
  { id: "e-35", lang: "mixed", type: "info", conf: 0.95, uni: null, expectAuto: true },
  { id: "e-36", lang: "fr-short", type: "other", conf: 0.35, uni: null, expectAuto: false },
  { id: "e-37", lang: "fr-empty", type: "other", conf: 0.2, uni: null, expectAuto: false },
  { id: "e-38", lang: "en-fwd", type: "acceptance", conf: 0.93, uni: "Bordeaux", expectAuto: true, expectStatusAppId: APPS[0].id },
  { id: "e-39", lang: "en-newsletter", type: "info", conf: 0.92, uni: null, expectAuto: true },
  { id: "e-40", lang: "it-visa-centre", type: "visa_update", conf: 0.94, uni: null, expectAuto: true },
];

describe("Stage 6 Deep Eval — Emails (40 multilingual & edge cases)", () => {
  it.each(CASES)("$id ($lang/$type, conf=$conf)", (c) => {
    const parsed = emailClassificationSchema.parse({
      type: c.type,
      confidence: c.conf,
      hasDoubt: false,
      summary: `Résumé ${c.id}`,
      urgency: c.type === "acceptance" || c.type === "refusal" ? "high" : c.type === "info" ? "low" : "normal",
      importance: c.type === "acceptance" || c.type === "refusal" ? 5 : c.type === "info" ? 1 : 3,
      language: c.lang.slice(0, 12),
      extracted: {
        universityName: c.uni,
        programName: null,
        amountMinor: c.type === "payment_requested" ? 5000 : null,
        currency: c.type === "payment_requested" ? "EUR" : null,
        deadline: c.type === "deadline" ? "2027-03-15" : null,
        documentsList: c.type === "documents_requested" ? ["transcript"] : [],
        referenceNumber: null,
      },
      proposedChanges: c.type === "acceptance" || c.type === "refusal" || c.type === "interview_invitation"
        ? [{ kind: "application_status", applicationId: "99999999-9999-4999-8999-999999999999", targetStatus: null, title: null, dueDate: null, documentCodes: [], amountMinor: null, currency: null, note: null }]
        : [],
    });

    const normalized = normalizeSafeProposedChanges({
      classification: parsed,
      applications: c.singleApp ? [APPS[0]] : APPS,
      defaultApplicationId: c.defaultAppId ?? null,
      hasVisaFile: true,
    });
    expect(shouldAutoApplyClassification(parsed, normalized)).toBe(c.expectAuto);
    for (const p of normalized) {
      expect(p.applicationId).not.toBe("99999999-9999-4999-8999-999999999999");
    }
    if (c.expectStatusAppId !== undefined) {
      const statusProp = normalized.find((p) => p.kind === "application_status");
      expect(statusProp?.applicationId ?? null).toBe(c.expectStatusAppId);
    }
  });
});
