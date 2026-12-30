import { describe, expect, it } from "vitest";
import { dedupeMissingDocs, dedupePortalDocuments } from "@/features/student-portal/dedupe-documents";

const baseDoc = {
  nameFr: "Diplôme du Baccalauréat",
  nameEn: "Baccalaureate Diploma",
  nameAr: "شهادة البكالوريا",
  isRequired: true,
  needsTranslation: false,
  yearLabel: null,
  canUpload: true,
  rejectionReason: null,
  files: [],
};

describe("dedupePortalDocuments", () => {
  it("merges identical document codes across application, visa, and scholarship into one row", () => {
    const result = dedupePortalDocuments([
      { ...baseDoc, id: "11111111-1111-4111-8111-111111111111", code: "baccalaureate", fileKind: "visa", status: "missing", needsTranslation: true },
      { ...baseDoc, id: "22222222-2222-4222-8222-222222222222", code: "baccalaureate", fileKind: "application", status: "missing" },
      { ...baseDoc, id: "33333333-3333-4333-8333-333333333333", code: "baccalaureate", fileKind: "scholarship", status: "missing" },
    ]);
    expect(result).toHaveLength(1);
    expect(result[0].fileKinds).toEqual(["application", "visa", "scholarship"]);
    expect(result[0].needsTranslation).toBe(true);
    expect(result[0].id).toBe("22222222-2222-4222-8222-222222222222");
  });

  it("keeps distinct yearLabel rows separate for yearly transcripts", () => {
    const result = dedupePortalDocuments([
      { ...baseDoc, id: "11111111-1111-4111-8111-111111111111", code: "academic_transcript", fileKind: "application", status: "missing", yearLabel: "2023" },
      { ...baseDoc, id: "22222222-2222-4222-8222-222222222222", code: "academic_transcript", fileKind: "visa", status: "missing", yearLabel: "2023" },
      { ...baseDoc, id: "33333333-3333-4333-8333-333333333333", code: "academic_transcript", fileKind: "application", status: "missing", yearLabel: "2024" },
    ]);
    expect(result).toHaveLength(2);
    expect(result.find((d) => d.yearLabel === "2023")?.fileKinds).toEqual(["application", "visa"]);
    expect(result.find((d) => d.yearLabel === "2024")?.fileKinds).toEqual(["application"]);
  });

  it("deduplicates reused files shown on multiple siblings", () => {
    const f = { kind: "original", originalName: "bac.pdf", mimeType: "application/pdf", size: 100, uploadedByStudent: true, createdAt: "2026-12-30T10:00:00Z" };
    const result = dedupePortalDocuments([
      { ...baseDoc, id: "11111111-1111-4111-8111-111111111111", code: "baccalaureate", fileKind: "application", status: "received", files: [{ ...f, id: "aaaa" }] },
      { ...baseDoc, id: "22222222-2222-4222-8222-222222222222", code: "baccalaureate", fileKind: "visa", status: "received", files: [{ ...f, id: "bbbb" }] },
    ]);
    expect(result).toHaveLength(1);
    expect(result[0].files).toHaveLength(1);
  });

  it("deduplicates missing docs on home and keeps rejected first", () => {
    const result = dedupeMissingDocs([
      { code: "baccalaureate", nameFr: "Bac", nameEn: "Bac", nameAr: "بكالوريا", status: "missing", fileKind: "visa", rejectionReason: null },
      { code: "passport", nameFr: "Passeport", nameEn: "Passport", nameAr: "جواز", status: "missing", fileKind: "visa", rejectionReason: null },
      { code: "passport", nameFr: "Passeport", nameEn: "Passport", nameAr: "جواز", status: "rejected", fileKind: "application", rejectionReason: "Blurry" },
      { code: "baccalaureate", nameFr: "Bac", nameEn: "Bac", nameAr: "بكالوريا", status: "missing", fileKind: "application", rejectionReason: null },
    ]);
    expect(result).toHaveLength(2);
    expect(result[0].code).toBe("passport");
    expect(result[0].status).toBe("rejected");
    expect(result[0].fileKinds).toEqual(["application", "visa"]);
    expect(result[1].fileKinds).toEqual(["application", "visa"]);
  });
});
