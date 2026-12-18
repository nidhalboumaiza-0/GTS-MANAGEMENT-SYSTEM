export const MAX_STUDENT_PHOTO_BYTES = 5 * 1024 * 1024;
export const STUDENT_PHOTO_OUTPUT_PX = 512;
export const STUDENT_PHOTO_WEBP_QUALITY = 0.8;

const ALLOWED_PHOTO_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_PHOTO_EXTS = new Set(["jpg", "jpeg", "png", "webp"]);

export interface CropAreaPixels {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type PhotoFileCheckResult =
  | { ok: true; mimeType: string }
  | { ok: false; reason: "invalidType" | "tooLarge" };

/**
 * Validates user-chosen photo File metadata (JPG/PNG/WebP, max 5 MB).
 */
export function validateStudentPhotoFile(file: {
  name: string;
  type: string;
  size: number;
}): PhotoFileCheckResult {
  if (file.size <= 0 || file.size > MAX_STUDENT_PHOTO_BYTES) {
    return { ok: false, reason: "tooLarge" };
  }
  const lowerType = file.type.trim().toLowerCase();
  const ext = file.name.split(".").pop()?.trim().toLowerCase() ?? "";
  if (ALLOWED_PHOTO_MIMES.has(lowerType)) {
    return { ok: true, mimeType: lowerType };
  }
  if (!lowerType && ALLOWED_PHOTO_EXTS.has(ext)) {
    const inferred = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
    return { ok: true, mimeType: inferred };
  }
  return { ok: false, reason: "invalidType" };
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not decode image"));
    img.src = src;
  });
}

function canvasToWebpBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob || blob.size === 0) {
          reject(new Error("WebP encoding returned empty output"));
          return;
        }
        resolve(blob);
      },
      "image/webp",
      quality,
    );
  });
}

/**
 * Renders the square crop area onto a 512x512 canvas and exports a WebP File (~80% quality).
 */
export async function renderCroppedPhotoWebp(
  imageSrc: string,
  cropArea: CropAreaPixels,
  fileNameBase = "student-photo",
): Promise<File> {
  const image = await loadImageElement(imageSrc);
  const canvas = document.createElement("canvas");
  canvas.width = STUDENT_PHOTO_OUTPUT_PX;
  canvas.height = STUDENT_PHOTO_OUTPUT_PX;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    image,
    Math.max(0, Math.round(cropArea.x)),
    Math.max(0, Math.round(cropArea.y)),
    Math.max(1, Math.round(cropArea.width)),
    Math.max(1, Math.round(cropArea.height)),
    0,
    0,
    STUDENT_PHOTO_OUTPUT_PX,
    STUDENT_PHOTO_OUTPUT_PX,
  );

  const blob = await canvasToWebpBlob(canvas, STUDENT_PHOTO_WEBP_QUALITY);
  return new File([blob], `${fileNameBase}.webp`, { type: "image/webp" });
}
