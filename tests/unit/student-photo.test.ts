import { describe, expect, it } from "vitest";
import { getAvatarToneClass, getStudentInitials } from "@/components/ui/avatar";
import { MAX_STUDENT_PHOTO_BYTES, validateStudentPhotoFile } from "@/features/students/photo-crop";

describe("Module 10B: student avatar initials, colors, and photo checks", () => {
  it("computes Latin and Arabic initials cleanly", () => {
    expect(getStudentInitials("Seif Ben Salah")).toBe("SS");
    expect(getStudentInitials("Amine Trabelsi")).toBe("AT");
    expect(getStudentInitials("Cherif")).toBe("CH");
    expect(getStudentInitials("   ")).toBe("?");
    expect(getStudentInitials("يوسف بن علي")).toBe("يع");
  });

  it("maps student names deterministically onto token-backed WCAG AA tone classes", () => {
    const toneA1 = getAvatarToneClass("stu-123");
    const toneA2 = getAvatarToneClass("stu-123");
    expect(toneA1).toBe(toneA2);
    expect(toneA1).toMatch(/bg-(info|success|warning|danger|surface)-/);
  });

  it("accepts valid JPG, PNG, and WebP images within 5 MB and rejects others", () => {
    expect(validateStudentPhotoFile({ name: "face.jpg", type: "image/jpeg", size: 120_000 })).toEqual({
      ok: true,
      mimeType: "image/jpeg",
    });
    expect(validateStudentPhotoFile({ name: "face.png", type: "image/png", size: 120_000 })).toEqual({
      ok: true,
      mimeType: "image/png",
    });
    expect(validateStudentPhotoFile({ name: "face.webp", type: "image/webp", size: MAX_STUDENT_PHOTO_BYTES })).toEqual({
      ok: true,
      mimeType: "image/webp",
    });
    expect(validateStudentPhotoFile({ name: "doc.pdf", type: "application/pdf", size: 50_000 })).toEqual({
      ok: false,
      reason: "invalidType",
    });
    expect(validateStudentPhotoFile({ name: "huge.png", type: "image/png", size: MAX_STUDENT_PHOTO_BYTES + 1 })).toEqual({
      ok: false,
      reason: "tooLarge",
    });
    expect(validateStudentPhotoFile({ name: "empty.png", type: "image/png", size: 0 })).toEqual({
      ok: false,
      reason: "tooLarge",
    });
  });
});
