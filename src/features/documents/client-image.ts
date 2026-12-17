import {
  classifyClientFile,
  DOCUMENT_MAX_BYTES,
  type ClientFileRejection,
} from "./schemas";

const MAX_IMAGE_DIMENSION = 2048;
const COMPRESS_SIZE_THRESHOLD = 1_500_000;
const JPEG_QUALITIES = [0.85, 0.72, 0.56];

export type PreparedUploadFile =
  | {
      ok: true;
      file: File;
      mimeType: "application/pdf" | "image/jpeg" | "image/png";
      ext: "pdf" | "jpg" | "png";
      size: number;
    }
  | ClientFileRejection;

function loadHtmlImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Image decode failed"));
    };
    img.src = objectUrl;
  });
}

function canvasToJpegBlob(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/jpeg", quality);
  });
}

function scaleDimensions(width: number, height: number): { w: number; h: number } {
  const longest = Math.max(width, height);
  if (longest <= MAX_IMAGE_DIMENSION || longest === 0) {
    return { w: width, h: height };
  }
  const ratio = MAX_IMAGE_DIMENSION / longest;
  return {
    w: Math.max(1, Math.round(width * ratio)),
    h: Math.max(1, Math.round(height * ratio)),
  };
}

function toJpegFileName(name: string): string {
  const base = name.replace(/\.[^.]+$/, "").trim() || "image";
  return `${base}.jpg`;
}

async function compressImageWithCanvas(file: File): Promise<File | null> {
  const img = await loadHtmlImage(file);
  const { w, h } = scaleDimensions(img.naturalWidth, img.naturalHeight);
  const needsResize = w !== img.naturalWidth || h !== img.naturalHeight;

  if (!needsResize && file.size <= COMPRESS_SIZE_THRESHOLD) {
    return file;
  }

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  let bestBlob: Blob | null = null;
  for (const quality of JPEG_QUALITIES) {
    const candidate = await canvasToJpegBlob(canvas, quality);
    if (!candidate) continue;
    bestBlob = candidate;
    if (candidate.size <= COMPRESS_SIZE_THRESHOLD) break;
  }

  if (!bestBlob) return null;
  if (file.size <= DOCUMENT_MAX_BYTES && bestBlob.size >= file.size && !needsResize) {
    return file;
  }
  return new File([bestBlob], toJpegFileName(file.name), { type: "image/jpeg" });
}

export async function prepareFileForUpload(
  file: File,
): Promise<PreparedUploadFile> {
  const classified = classifyClientFile(file);
  if (!classified.ok) return classified;

  if (classified.kind === "pdf") {
    return {
      ok: true,
      file,
      mimeType: "application/pdf",
      ext: "pdf",
      size: file.size,
    };
  }

  try {
    const compressed = await compressImageWithCanvas(file);
    const candidate = compressed ?? file;
    if (candidate.size <= 0 || candidate.size > DOCUMENT_MAX_BYTES) {
      return { ok: false, errorKey: "fileTooLarge" };
    }
    const isJpeg = candidate.type === "image/jpeg";
    return {
      ok: true,
      file: candidate,
      mimeType: isJpeg ? "image/jpeg" : "image/png",
      ext: isJpeg ? "jpg" : "png",
      size: candidate.size,
    };
  } catch {
    if (file.size <= DOCUMENT_MAX_BYTES && file.size > 0) {
      return {
        ok: true,
        file,
        mimeType: classified.mimeType,
        ext: classified.ext,
        size: file.size,
      };
    }
    return { ok: false, errorKey: "fileTooLarge" };
  }
}
