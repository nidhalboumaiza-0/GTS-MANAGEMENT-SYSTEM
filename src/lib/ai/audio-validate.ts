export const MAX_VOICE_BYTES = 3 * 1024 * 1024;
export const MAX_VOICE_SECONDS = 60;
export const MIN_BILLED_VOICE_SECONDS = 10;

export type DetectedAudioFormat = "webm" | "mp4" | "ogg" | "wav" | "flac";

const ALLOWED_LANGUAGES = new Set(["fr", "ar", "en"]);

export function sanitizeVoiceLanguage(raw: unknown): string | undefined {
  const s = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return ALLOWED_LANGUAGES.has(s) ? s : undefined;
}

function bytesMatch(bytes: Uint8Array, offset: number, sig: number[]): boolean {
  return sig.every((b, i) => bytes[offset + i] === b);
}

/**
 * D5: Sniffs real audio container from leading magic bytes instead of trusting Content-Type.
 */
export function detectAudioMagicBytes(bytes: Uint8Array): DetectedAudioFormat | null {
  if (bytes.byteLength < 12) return null;
  if (bytesMatch(bytes, 0, [0x1a, 0x45, 0xdf, 0xa3])) return "webm";
  if (bytesMatch(bytes, 4, [0x66, 0x74, 0x79, 0x70])) return "mp4";
  if (bytesMatch(bytes, 0, [0x4f, 0x67, 0x67, 0x53])) return "ogg";
  if (bytesMatch(bytes, 0, [0x52, 0x49, 0x46, 0x46]) && bytesMatch(bytes, 8, [0x57, 0x41, 0x56, 0x45])) return "wav";
  if (bytesMatch(bytes, 0, [0x66, 0x4c, 0x61, 0x43])) return "flac";
  return null;
}

export function audioMimeForFormat(fmt: DetectedAudioFormat): string {
  return fmt === "mp4" ? "audio/mp4" : `audio/${fmt}`;
}
