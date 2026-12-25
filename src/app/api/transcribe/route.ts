import { NextResponse } from "next/server";
import {
  AiBudgetPausedError,
  AiDailyLimitError,
  AiNotConfiguredError,
  audioMimeForFormat,
  detectAudioMagicBytes,
  isSttConfigured,
  MAX_VOICE_BYTES,
  MAX_VOICE_SECONDS,
  sanitizeVoiceLanguage,
  transcribeAiAudio,
} from "@/lib/ai";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const jsonErr = (errorKey: string, status: number) => NextResponse.json({ errorKey }, { status, headers: NO_STORE });

function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    // A5: Compare Origin host with x-forwarded-host or Host header (not internal request.url).
    const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const expectedHost = forwarded || request.headers.get("host") || new URL(request.url).host;
    return new URL(origin).host === expectedHost;
  } catch {
    return false;
  }
}

function mapTranscribeError(err: unknown): { status: number; errorKey: string } {
  if (err instanceof AiNotConfiguredError) return { status: 503, errorKey: "not_configured" };
  if (err instanceof AiBudgetPausedError) return { status: 402, errorKey: "budget_paused" };
  if (err instanceof AiDailyLimitError) return { status: 429, errorKey: "daily_limit" };
  return { status: 500, errorKey: "generic_error" };
}

function parseDuration(raw: FormDataEntryValue | null): number | "invalid" | "too_long" {
  // A6: Missing or non-numeric durationSeconds must be rejected with 400 (never skip the 60s limit).
  if (typeof raw !== "string" || !raw.trim()) return "invalid";
  const dur = Number(raw);
  if (!Number.isFinite(dur) || dur < 0) return "invalid";
  return dur > MAX_VOICE_SECONDS ? "too_long" : dur;
}

async function parseValidatedAudioForm(request: Request): Promise<{ bytes: Uint8Array; mediaType: string; duration: number; language?: string } | { errorKey: string; status: number }> {
  const fd = await request.formData().catch(() => null);
  const file = fd?.get("file");
  if (!fd || !(file instanceof File)) return { errorKey: "unsupported_format", status: 400 };
  if (file.size === 0) return { errorKey: "empty_audio", status: 400 };
  if (file.size > MAX_VOICE_BYTES) return { errorKey: "too_large", status: 400 };
  const duration = parseDuration(fd.get("durationSeconds"));
  if (duration === "invalid") return { errorKey: "unsupported_format", status: 400 };
  if (duration === "too_long") return { errorKey: "too_long", status: 400 };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const format = detectAudioMagicBytes(bytes);
  if (!format) return { errorKey: "unsupported_format", status: 400 };
  return { bytes, mediaType: audioMimeForFormat(format), duration, language: sanitizeVoiceLanguage(fd.get("language")) };
}

/**
 * D5: POST /api/transcribe — active staff only, same origin, <= 3 MB, magic-byte checked, <= 60s.
 * NEVER stores audio or transcript on disk, bucket, database, or logs.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonErr("forbidden", 403);
  const session = await requireUser({ locale: "fr", mode: "action" }).catch(() => null);
  if (!session) return jsonErr("forbidden", 403);
  if (!isSttConfigured()) return jsonErr("not_configured", 503);

  const parsed = await parseValidatedAudioForm(request);
  if ("errorKey" in parsed) return jsonErr(parsed.errorKey, parsed.status);

  try {
    const out = await transcribeAiAudio({
      feature: "voice_transcribe", audio: parsed.bytes, mediaType: parsed.mediaType,
      durationSeconds: parsed.duration, language: parsed.language,
      supabase: session.supabase, userId: session.user.id,
    });
    const text = (out.text ?? "").trim();
    if (!text) return jsonErr("empty_audio", 422);
    return NextResponse.json({ text, durationInSeconds: out.durationInSeconds, billedSeconds: out.billedSeconds }, { headers: NO_STORE });
  } catch (err) {
    const mapped = mapTranscribeError(err);
    return jsonErr(mapped.errorKey, mapped.status);
  }
}
