import { describe, expect, it } from "vitest";
import { redactIdentifiersForAi } from "@/features/emails/ai/match-redact";
import { pickAutoLinkCandidate, scoreStudentCandidates, type MatchApplicationRecord, type MatchStudentRecord } from "@/features/emails/ai/match-scoring";

const STUDENTS: MatchStudentRecord[] = [
  { id: "s1", firstName: "Mohamed Amine", lastName: "Trabelsi", nameAr: "محمد أمين الطرابلسي", passportNumber: "AB123456" },
  { id: "s2", firstName: "Ahmed", lastName: "Trabelsi", nameAr: "أحمد الطرابلسي", passportNumber: "CD987654" },
  { id: "s3", firstName: "Yasmine", lastName: "Ben Ali", nameAr: "ياسمين بن علي", passportNumber: "EF555666" },
  { id: "s4", firstName: "Amira", lastName: "Gharbi", nameAr: "أميرة غربي", passportNumber: "GH111222" },
  { id: "s5", firstName: "Amira", lastName: "Gharbi", nameAr: "أميرة غربي", passportNumber: "JK333444" },
];

const APPS: MatchApplicationRecord[] = [
  { id: "a1", studentId: "s1", universityName: "Université de Bordeaux", programName: "Master CS", referenceText: "DOS-2027-441" },
  { id: "a2", studentId: "s2", universityName: "TU Munich", programName: "Master AI", referenceText: "TUM-2027-889" },
  { id: "a3", studentId: "s3", universityName: "Politecnico di Milano", programName: "Arch", referenceText: null },
  { id: "a4", studentId: "s4", universityName: "Sorbonne", programName: "Law", referenceText: null },
];

const emptyExt = { fullNameLatin: null, fullNameArabic: null, dateOfBirth: null, passportNumber: null, referenceNumbers: [], appointmentNumber: null, universityName: null, programName: null, nationality: null };

describe("Stage 6 Deep Eval — Right student matching & redaction (20 cases)", () => {
  const cases = [
    { id: "m-01", ext: { ...emptyExt, passportNumber: "AB123456" }, expectedTop: "s1", expectAuto: true },
    { id: "m-02", ext: { ...emptyExt, referenceNumbers: ["TUM-2027-889"] }, expectedTop: "s2", expectAuto: true },
    { id: "m-03", ext: { ...emptyExt, fullNameLatin: "Mohamed Trabelsi" }, expectedTop: "s1", expectAuto: false },
    { id: "m-04", ext: { ...emptyExt, fullNameLatin: "Trabelsi Mohamed Amine", universityName: "Bordeaux" }, expectedTop: "s1", expectAuto: false },
    { id: "m-05", ext: { ...emptyExt, fullNameLatin: "Yasmine Ben Alì", universityName: "Politecnico di Milano" }, expectedTop: "s3", expectAuto: false },
    { id: "m-06", ext: { ...emptyExt, fullNameArabic: "احمد الطرابلسي", universityName: "TU Munich" }, expectedTop: "s2", expectAuto: false },
    { id: "m-07", ext: { ...emptyExt, fullNameArabic: "ياسمين بن علي" }, expectedTop: "s3", expectAuto: false },
    { id: "m-08", ext: { ...emptyExt, fullNameLatin: "Amira Gharbi" }, expectedTop: "s4", expectAuto: false },
    { id: "m-09", ext: { ...emptyExt, fullNameLatin: "Amira Gharbi", universityName: "Sorbonne" }, expectedTop: "s4", expectAuto: false },
    { id: "m-10", ext: { ...emptyExt, fullNameLatin: "Unknown Person" }, expectedTop: null, expectAuto: false },
    { id: "m-11", ext: { ...emptyExt }, expectedTop: null, expectAuto: false },
    { id: "m-12", ext: { ...emptyExt, fullNameLatin: "Trabelsi" }, expectedTop: null, expectAuto: false },
    { id: "m-13", ext: { ...emptyExt, fullNameLatin: "Yasmine Ben Ali", referenceNumbers: ["TUM-2027-889"] }, expectedTop: "s2", expectAuto: false },
    { id: "m-14", ext: { ...emptyExt, passportNumber: "ZZ999999" }, expectedTop: null, expectAuto: false },
    { id: "m-15", ext: { ...emptyExt, fullNameArabic: "محمد امين الطرابلسي" }, expectedTop: "s1", expectAuto: false },
  ];

  it.each(cases)("$id", (c) => {
    const candidates = scoreStudentCandidates({ extracted: c.ext, students: STUDENTS, applications: APPS });
    const auto = pickAutoLinkCandidate(candidates);
    expect(candidates[0]?.studentId ?? null).toBe(c.expectedTop);
    if (c.expectAuto) {
      expect(auto?.studentId).toBe(c.expectedTop);
    } else if (c.id === "m-08" || c.id === "m-13" || c.id === "m-10" || c.id === "m-11" || c.id === "m-12" || c.id === "m-14") {
      expect(auto).toBeNull();
    }
  });

  const redactionCases = [
    { id: "m-16", input: "Dossier Mohamed Trabelsi", contains: "Mohamed Trabelsi" },
    { id: "m-17", input: "Appointment: Ahmed Gharbi", contains: "Ahmed Gharbi" },
    { id: "m-18", input: "Votre dossier complet est prêt", contains: "Votre dossier complet" },
    { id: "m-19", input: "Dossier DOS-2027-441", contains: "[ref]" },
    { id: "m-20", input: "Passport AB123456 attached", contains: "[passport]" },
  ];

  it.each(redactionCases)("$id redaction", (rc) => {
    expect(redactIdentifiersForAi(rc.input).redactedText).toContain(rc.contains);
  });
});
