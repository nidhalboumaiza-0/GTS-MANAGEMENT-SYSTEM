const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
const JPEG_MAGIC = [0xff, 0xd8, 0xff];
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function startsWithBytes(bytes: Uint8Array, prefix: number[]): boolean {
  if (bytes.length < prefix.length) return false;
  return prefix.every((expected, idx) => bytes[idx] === expected);
}

export function sniffAllowedDocumentMime(bytes: Uint8Array): "application/pdf" | "image/jpeg" | "image/png" | null {
  if (startsWithBytes(bytes, PDF_MAGIC)) return "application/pdf";
  if (startsWithBytes(bytes, JPEG_MAGIC)) return "image/jpeg";
  if (startsWithBytes(bytes, PNG_MAGIC)) return "image/png";
  return null;
}
