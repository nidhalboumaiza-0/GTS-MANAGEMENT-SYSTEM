import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { isEligibleOrgDomain } from "@/features/universities/ai/email-domain-suggestions";
import { isQuoteInSourceText } from "@/features/universities/ai/extract-university";
import {
  verifyStructuredTranslationFacts,
  verifyTranslationPreservesFacts,
} from "@/features/universities/ai/translation-guard";

describe("Part C: University AI help (C1, C4, C5)", () => {
  it("C1: catches changed dates, amounts, scores, missing docs; accepts separator/currency normalization & lowercase 'act'", () => {
    // Must REJECT:
    expect(verifyTranslationPreservesFacts("Deadline: 11 December 2026", "Date limite : 21 décembre 2026").ok).toBe(false);
    expect(verifyTranslationPreservesFacts("Fee €100", "Frais 900 €").ok).toBe(false);
    expect(verifyTranslationPreservesFacts("Fee 100 euros", "Frais 200 euros").ok).toBe(false);
    expect(verifyTranslationPreservesFacts("IELTS 6.5 required", "IELTS 5.5 requis").ok).toBe(false);
    expect(verifyTranslationPreservesFacts("Average 12/20", "Moyenne 10/20").ok).toBe(false);
    expect(verifyTranslationPreservesFacts("Fee 100 EUR", "Frais 1100 EUR").ok).toBe(false);
    expect(verifyTranslationPreservesFacts("Deadline 15 janvier", "الموعد 20 جانفي").ok).toBe(false);

    // Document count mismatch must REJECT:
    expect(verifyStructuredTranslationFacts(
      { howToApply: "Apply online", languageRequirement: null, requiredDocuments: ["CV", "Passport", "Transcript"] },
      { howToApply: "Postuler en ligne", languageRequirement: null, requiredDocuments: ["CV", "Passeport"] },
    ).ok).toBe(false);

    // Must ACCEPT:
    expect(verifyTranslationPreservesFacts("Fee 1,500 USD", "Frais 1 500 USD").ok).toBe(true);
    expect(verifyTranslationPreservesFacts("Fee 1500 EUR", "Frais 1 500 €").ok).toBe(true);
    expect(verifyTranslationPreservesFacts("You must act before May", "Vous devez agir avant mai").ok).toBe(true);
    expect(verifyTranslationPreservesFacts("Deadline: 11 December 2026", "Date limite : 11 décembre 2026").ok).toBe(true);
    expect(verifyTranslationPreservesFacts("Deadline: 15 February", "الموعد النهائي: ١٥ فيفري").ok).toBe(true);
  });

  it("C4: checks quotes verbatim (ignoring whitespace/case)", () => {
    const src = "Tuition is 150 EUR per year.\nApply online at Bordeaux portal.";
    expect(isQuoteInSourceText("Tuition is 150 EUR per year.", src)).toBe(true);
    expect(isQuoteInSourceText("tuition  is 150 eur per year", src)).toBe(true);
    expect(isQuoteInSourceText("Fee is 0 EUR for everyone.", src)).toBe(false);
  });

  it("C5: blocks visa centres, embassies, gov, social, personal providers (any TLD), subdomains of known domains, and linked universities", () => {
    const known = new Set(["unipi.it", "u-bordeaux.fr"]);
    const dismissed = new Set<string>();
    const blocked = [
      "noreply@campusfrance.org",
      "info@vfsglobal.com",
      "rdv@tlscontact.com",
      "support@almaviva-visa.it",
      "contact@diplomatie.gouv.fr",
      "notification@facebookmail.com",
      "no-reply@accounts.google.com",
      "updates@linkedin.com",
      "student@yahoo.it",
      "student@hotmail.fr",
      "student@outlook.fr",
      "student@live.de",
      "student@gmx.at",
      "intl@international.unipi.it",
    ];
    for (const sender of blocked) {
      expect(isEligibleOrgDomain({ senderEmail: sender, knownDomains: known, dismissedDomains: dismissed }), `Must block ${sender}`).toBeNull();
    }
    // Linked university or non-school category must return null
    expect(isEligibleOrgDomain({ senderEmail: "admissions@new-uni.eu", linkedUniversityId: "u-1", knownDomains: known, dismissedDomains: dismissed })).toBeNull();
    expect(isEligibleOrgDomain({ senderEmail: "admissions@new-uni.eu", aiCategory: "visa_update", knownDomains: known, dismissedDomains: dismissed })).toBeNull();
    // Legitimate unknown university domain IS eligible
    expect(isEligibleOrgDomain({ senderEmail: "admissions@polito-new.eu", aiCategory: "acceptance", knownDomains: known, dismissedDomains: dismissed })).toBe("polito-new.eu");
  });
});
