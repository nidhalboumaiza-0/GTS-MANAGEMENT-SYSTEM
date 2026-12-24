import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { emitOutcomeNotifications } from "@/features/emails/ai/classify-helpers";
import { maskPassportsInText } from "@/features/emails/ai/match-redact";
import {
  hashPassportForMatch,
  pickAutoLinkCandidate,
  redactIdentifiersForAi,
  scoreStudentCandidates,
} from "@/features/emails/ai/match-scoring";

describe("Module 15E: AI unmatched student matching & importance", () => {
  it("does not mask human names or words without digits after dossier/appointment/confirmation (A2)", () => {
    expect(redactIdentifiersForAi("Dossier Mohamed Trabelsi").redactedText).toBe("Dossier Mohamed Trabelsi");
    expect(redactIdentifiersForAi("Appointment: Ahmed Gharbi").redactedText).toBe("Appointment: Ahmed Gharbi");
    expect(redactIdentifiersForAi("Votre dossier complet").redactedText).toBe("Votre dossier complet");
    const masked = redactIdentifiersForAi("Dossier DOS-2027-441");
    expect(masked.redactedText).not.toContain("DOS-2027-441");
    expect(masked.redactedText).toContain("[ref]");
    expect(masked.refTokens).toContain("DOS2027441");
    expect(maskPassportsInText("Passeport AB123456 expiré")).not.toContain("AB123456");
    expect(maskPassportsInText("Passeport AB123456 expiré")).toContain("[passport]");
  });

  it("redacts passport and reference numbers before calling the AI and keeps exact hash matching", () => {
    const red = redactIdentifiersForAi(
      "RDV Almaviva ALM-99881 pour Amira Ben Salah, passeport: AB123456, dossier: DOS-2027-441.",
    );
    expect(red.redactedText).not.toContain("AB123456");
    expect(red.redactedText).not.toContain("ALM-99881");
    expect(red.redactedText).not.toContain("DOS-2027-441");
    expect(red.redactedText).toContain("[passport]");
    expect(red.redactedText).toContain("[ref]");
    expect(red.passportHashes).toContain(hashPassportForMatch("AB123456"));
    expect(red.refTokens).toEqual(expect.arrayContaining(["ALM99881", "DOS2027441"]));

    const candidates = scoreStudentCandidates({
      extracted: {
        fullNameLatin: "Amira Ben Salah",
        fullNameArabic: null,
        dateOfBirth: null,
        universityName: null,
        programName: null,
        passportNumber: null,
        referenceNumbers: [],
        appointmentNumber: null,
        nationality: null,
      },
      preExtractedPassportHashes: red.passportHashes,
      preExtractedRefTokens: red.refTokens,
      students: [
        { id: "s-1", firstName: "Amira", lastName: "Ben Salah", nameAr: "أميرة بن صالح", passportNumber: "AB123456" },
        { id: "s-2", firstName: "Amira", lastName: "Ben Salah", nameAr: "أميرة بن صالح", passportNumber: "ZZ999999" },
      ],
      applications: [],
    });

    expect(candidates[0].studentId).toBe("s-1");
    expect(candidates[0].tier).toBe("sure");
    expect(candidates[0].reasons).toContain("same_passport");
    expect(pickAutoLinkCandidate(candidates)?.studentId).toBe("s-1");
  });

  it("auto-links Almaviva appointment email on unique exact passport match", () => {
    const candidates = scoreStudentCandidates({
      extracted: {
        fullNameLatin: "Amira Ben Salah",
        fullNameArabic: null,
        dateOfBirth: null,
        passportNumber: "ab 123 456",
        referenceNumbers: [],
        appointmentNumber: "ALM-99881",
        universityName: null,
        programName: null,
        nationality: "Tunisian",
      },
      students: [
        { id: "s-1", firstName: "Amira", lastName: "Ben Salah", nameAr: "أميرة بن صالح", passportNumber: "AB123456" },
        { id: "s-2", firstName: "Amira", lastName: "Ben Salah", nameAr: "أميرة بن صالح", passportNumber: "ZZ999999" },
      ],
      applications: [],
    });

    expect(hashPassportForMatch("ab 123 456")).toBe(hashPassportForMatch("AB123456"));
    expect(candidates[0].studentId).toBe("s-1");
    expect(candidates[0].tier).toBe("sure");
    expect(candidates[0].reasons).toContain("same_passport");
    expect(pickAutoLinkCandidate(candidates)?.studentId).toBe("s-1");
  });

  it("never auto-links when two students share the same name and matching university without sure ID", () => {
    const candidates = scoreStudentCandidates({
      extracted: {
        fullNameLatin: "Youssef Trabelsi",
        fullNameArabic: null,
        dateOfBirth: null,
        passportNumber: null,
        referenceNumbers: [],
        appointmentNumber: null,
        universityName: "Université de Lyon",
        programName: "Master CS",
        nationality: null,
      },
      students: [
        { id: "s-1", firstName: "Youssef", lastName: "Trabelsi", nameAr: null, passportNumber: "AA111111" },
        { id: "s-2", firstName: "Youssef", lastName: "Trabelsi", nameAr: null, passportNumber: "BB222222" },
      ],
      applications: [
        { id: "a-1", studentId: "s-1", universityName: "Université de Lyon", programName: "Master CS" },
        { id: "a-2", studentId: "s-2", universityName: "Université de Lyon", programName: "Master CS" },
      ],
    });

    expect(candidates).toHaveLength(2);
    expect(candidates[0].tier).toBe("likely");
    expect(candidates[0].reasons).toContain("same_name_and_university");
    expect(pickAutoLinkCandidate(candidates)).toBeNull();
  });

  it("skips notifications for importance=1 marketing/noise emails", async () => {
    const mockAdmin = {
      from: vi.fn(),
    } as unknown as Parameters<typeof emitOutcomeNotifications>[0]["admin"];

    await emitOutcomeNotifications({
      admin: mockAdmin,
      emailId: "e-mkt",
      studentId: "s-1",
      studentName: "Lina",
      subject: "Newsletter promo",
      autoApplied: true,
      createdDocumentTask: false,
      classification: {
        type: "info",
        confidence: 0.95,
        hasDoubt: false,
        summary: "Newsletter promotionnelle.",
        urgency: "low",
        importance: 1,
        importanceReason: "Marketing",
        language: "fr",
        extracted: { universityName: null, programName: null, amountMinor: null, currency: null, deadline: null, documentsList: [], referenceNumber: null },
        proposedChanges: [],
      },
    });

    expect(mockAdmin.from).not.toHaveBeenCalled();
  });
});
