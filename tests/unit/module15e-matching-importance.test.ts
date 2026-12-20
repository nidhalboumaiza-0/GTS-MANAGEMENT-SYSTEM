import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { emitOutcomeNotifications } from "@/features/emails/ai/classify-helpers";
import {
  hashPassportForMatch,
  pickAutoLinkCandidate,
  scoreStudentCandidates,
} from "@/features/emails/ai/match-scoring";

describe("Module 15E: AI unmatched student matching & importance", () => {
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
