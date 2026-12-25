import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

vi.mock("server-only", () => ({}));

import { detectAudioMagicBytes, sanitizeVoiceLanguage } from "@/lib/ai/audio-validate";
import { transcribeAiAudio } from "@/lib/ai/client";
import { createFakeTranscriptionModel } from "@/lib/ai/fake-model";
import { estimateSttCostUsd } from "@/lib/ai/pricing";
import { AiDailyLimitError, AiNotConfiguredError } from "@/lib/ai/errors";

describe("Module 18: Voice transcription validation, cost, and fake model", () => {
  it("D5: sniffs real WebM/MP4/WAV/OGG/FLAC magic bytes and rejects fake files", () => {
    const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
    const mp4 = new Uint8Array([0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
    const ogg = new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0x00, 0x02, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
    const wav = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45]);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    expect(detectAudioMagicBytes(webm)).toBe("webm");
    expect(detectAudioMagicBytes(mp4)).toBe("mp4");
    expect(detectAudioMagicBytes(ogg)).toBe("ogg");
    expect(detectAudioMagicBytes(wav)).toBe("wav");
    expect(detectAudioMagicBytes(png)).toBeNull();
    expect(detectAudioMagicBytes(new Uint8Array([1, 2, 3]))).toBeNull();
    expect(sanitizeVoiceLanguage("fr")).toBe("fr");
    expect(sanitizeVoiceLanguage("auto")).toBeUndefined();
    expect(sanitizeVoiceLanguage("de")).toBeUndefined();
  });

  it("D7: calculates real Groq Whisper cost with 10-second minimum", () => {
    const turboShort = estimateSttCostUsd({ model: "whisper-large-v3-turbo", durationSeconds: 3 });
    expect(turboShort.billedSeconds).toBe(10);
    expect(turboShort.costUsd).toBeCloseTo((10 / 3600) * 0.04, 6);

    const turboMinute = estimateSttCostUsd({ model: "whisper-large-v3-turbo", durationSeconds: 60 });
    expect(turboMinute.billedSeconds).toBe(60);
    expect(turboMinute.costUsd).toBeCloseTo((60 / 3600) * 0.04, 6);

    const v3 = estimateSttCostUsd({ model: "whisper-large-v3", durationSeconds: 30 });
    expect(v3.costUsd).toBeCloseTo((30 / 3600) * 0.111, 6);
  });

  it("D11: runs fake transcription model cleanly, rejects missing key, handles empty text & daily limit", async () => {
    const fakeAudio = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0, 0, 0, 0, 0]);
    const ok = await transcribeAiAudio({
      feature: "voice_transcribe",
      audio: fakeAudio,
      mediaType: "audio/webm",
      durationSeconds: 12,
      language: "fr",
      modelOverride: createFakeTranscriptionModel({ text: "Bonjour, quel est le statut de Rami ?", durationInSeconds: 12 }),
    });
    expect(ok.text).toBe("Bonjour, quel est le statut de Rami ?");
    expect(ok.billedSeconds).toBe(12);
    expect(ok.costUsd).toBeGreaterThan(0);

    const empty = await transcribeAiAudio({
      feature: "voice_transcribe",
      audio: fakeAudio,
      mediaType: "audio/webm",
      modelOverride: createFakeTranscriptionModel({ text: "" }),
    });
    expect(empty.text).toBe("");

    await expect(transcribeAiAudio({
      feature: "voice_transcribe",
      audio: fakeAudio,
      mediaType: "audio/webm",
      env: {},
    })).rejects.toThrow(AiNotConfiguredError);

    const mockLimitSb = {
      rpc: async () => ({ data: { budget_usd: 10, spent_usd: 0, calls_count: 0 }, error: null }),
      from: (table: string) => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: table === "app_settings" ? { value: 2 } : null, error: null }),
            eq: () => ({
              gte: async () => ({ count: 2, error: null }),
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient<Database>;

    await expect(transcribeAiAudio({
      feature: "voice_transcribe",
      audio: fakeAudio,
      mediaType: "audio/webm",
      supabase: mockLimitSb,
      userId: "u-1",
      modelOverride: createFakeTranscriptionModel({ text: "blocked" }),
    })).rejects.toThrow(AiDailyLimitError);
  });
});
