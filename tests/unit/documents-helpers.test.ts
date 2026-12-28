import { describe, expect, it } from "vitest";
import { resolveDocumentDisplayName } from "@/features/documents/platform-doc-label";
import {
  buildSuggestedDownloadName,
  classifyClientFile,
  DOCUMENT_INPUT_ACCEPT,
  DOCUMENT_MAX_BYTES,
  getAllowedStatusActions,
  groupChecklistItems,
  sanitizeOriginalFileName,
} from "@/features/documents/schemas";
import type { ChecklistDocumentItem } from "@/features/documents/types";

function makeDoc(
  overrides: Partial<ChecklistDocumentItem> & { id: string },
): ChecklistDocumentItem {
  return {
    studentId: "00000000-0000-4000-8000-000000000001",
    documentTypeId: "00000000-0000-4000-8000-000000000002",
    documentCode: "doc",
    documentName: "Document",
    isRequired: true,
    needsTranslation: false,
    status: "missing",
    rejectionReason: null,
    statusChangedAt: "2026-12-18T00:00:00Z",
    note: null,
    files: [],
    ...overrides,
  };
}

describe("Module 8: documents pure helpers", () => {
  it("uses JPEG/PNG/PDF accept string for iOS Safari automatic HEIC conversion", () => {
    expect(DOCUMENT_INPUT_ACCEPT).toBe("image/jpeg,image/png,application/pdf");
  });

  it("rejects HEIC/HEIF files clearly and validates accepted file types and max size", () => {
    expect(
      classifyClientFile({ name: "IMG_1234.HEIC", type: "image/heic", size: 500_000 }),
    ).toEqual({ ok: false, errorKey: "heicNotSupported" });

    expect(
      classifyClientFile({ name: "photo.heif", type: "", size: 500_000 }),
    ).toEqual({ ok: false, errorKey: "heicNotSupported" });

    expect(
      classifyClientFile({ name: "notes.docx", type: "application/msword", size: 1000 }),
    ).toEqual({ ok: false, errorKey: "unsupportedFileType" });

    expect(
      classifyClientFile({
        name: "huge.pdf",
        type: "application/pdf",
        size: DOCUMENT_MAX_BYTES + 1,
      }),
    ).toEqual({ ok: false, errorKey: "fileTooLarge" });

    expect(
      classifyClientFile({ name: "scan.JPG", type: "", size: 2048 }),
    ).toEqual({ ok: true, kind: "image", mimeType: "image/jpeg", ext: "jpg" });
  });

  it("groups checklist items in order: missing, rejected, to_translate, received, translated, validated", () => {
    const items: ChecklistDocumentItem[] = [
      makeDoc({ id: "v1", status: "validated" }),
      makeDoc({ id: "r1", status: "received" }),
      makeDoc({ id: "t1", status: "to_translate", needsTranslation: true }),
      makeDoc({ id: "m1", status: "missing" }),
      makeDoc({ id: "rej1", status: "rejected", rejectionReason: "Blurry" }),
    ];

    const groups = groupChecklistItems(items);
    expect(groups.map((g) => g.status)).toEqual([
      "missing",
      "rejected",
      "to_translate",
      "received",
      "validated",
    ]);
  });

  it("computes Rule 6 allowed status actions accurately", () => {
    expect(
      getAllowedStatusActions(
        makeDoc({ id: "1", status: "received", needsTranslation: false }),
      ),
    ).toMatchObject({
      canValidate: true,
      canMarkToTranslate: false,
      canReject: true,
    });

    expect(
      getAllowedStatusActions(
        makeDoc({ id: "2", status: "received", needsTranslation: true }),
      ),
    ).toMatchObject({
      canValidate: false,
      canMarkToTranslate: true,
      canReject: true,
      missingTranslationToValidate: true,
    });

    expect(
      getAllowedStatusActions(
        makeDoc({
          id: "3",
          status: "translated",
          needsTranslation: true,
          files: [
            {
              id: "f1",
              studentDocumentId: "3",
              studentId: "s1",
              kind: "translation",
              originalName: "licence-fr.pdf",
              storagePath: "a/b/c.pdf",
              mimeType: "application/pdf",
              size: 100,
              uploadedById: "u1",
              uploadedByName: "Staff",
              createdAt: "2026-12-18T00:00:00Z",
            },
          ],
        }),
      ),
    ).toMatchObject({
      canValidate: true,
      canReject: true,
      missingTranslationToValidate: false,
    });

    expect(buildSuggestedDownloadName("passport", "translation", "image/jpeg")).toBe(
      "passport-translation.jpg",
    );
    expect(
      buildSuggestedDownloadName(
        "passport",
        "original",
        "application/pdf",
        "Relevé notes S1.pdf",
      ),
    ).toBe("Relevé notes S1.pdf");
    expect(
      buildSuggestedDownloadName(
        "passport",
        "original",
        "image/jpeg",
        "C:\\fakepath\\scan_bac.png",
      ),
    ).toBe("scan_bac.jpg");
    expect(sanitizeOriginalFileName("C:\\Users\\test\\mon<doc>?.pdf")).toBe(
      "mondoc.pdf",
    );
  });

  it("resolves country-appropriate platform_certificate labels so Italy never says Campus France", () => {
    expect(resolveDocumentDisplayName("platform_certificate", "Attestation Campus France / plateforme", "fr", "it")).toBe(
      "Attestation de pré-inscription Universitaly",
    );
    expect(resolveDocumentDisplayName("platform_certificate", "Attestation Campus France / plateforme", "fr", "fr")).toBe(
      "Attestation Campus France (Études en France)",
    );
    expect(resolveDocumentDisplayName("platform_certificate", "Attestation Campus France / plateforme", "fr", "de")).toBe(
      "Attestation uni-assist (VPD)",
    );
    expect(resolveDocumentDisplayName("platform_certificate", "Attestation Campus France / plateforme", "fr", "es")).toBe(
      "Attestation de plateforme de candidature",
    );
    expect(resolveDocumentDisplayName("passport", "Passeport", "fr", "it")).toBe("Passeport");
  });
});
