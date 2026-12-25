"use client";

import * as React from "react";

export type VoiceLang = "auto" | "fr" | "ar" | "en";
export type VoiceState = "ready" | "asking_permission" | "recording" | "transcribing" | "error";

const VOICE_LANG_STORAGE_KEY = "gts_voice_lang";
const MAX_RECORD_SECONDS = 60;
const MIME_CANDIDATES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"] as const;

interface RecorderBag {
  rec: MediaRecorder | null; stream: MediaStream | null; chunks: Blob[];
  cancelled: boolean; startedAt: number;
  timer: ReturnType<typeof setInterval> | null; raf: number | null; audioCtx: AudioContext | null;
}

const emptyBag = (): RecorderBag => ({ rec: null, stream: null, chunks: [], cancelled: false, startedAt: 0, timer: null, raf: null, audioCtx: null });

function pickSupportedMime(): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return undefined;
  return MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m));
}

function mapMediaErrorKey(err: unknown): string {
  const name = err instanceof DOMException ? err.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") return "permission_denied";
  if (name === "NotFoundError" || name === "DevicesNotFoundError") return "no_microphone";
  if (name === "NotReadableError" || name === "TrackStartError") return "mic_in_use";
  return "generic_error";
}

function readStoredLang(): VoiceLang {
  if (typeof window === "undefined") return "auto";
  const v = window.localStorage.getItem(VOICE_LANG_STORAGE_KEY);
  return v === "fr" || v === "ar" || v === "en" ? v : "auto";
}

function resetBag(bag: RecorderBag) {
  if (bag.timer) { clearInterval(bag.timer); bag.timer = null; }
  if (bag.raf) { cancelAnimationFrame(bag.raf); bag.raf = null; }
  if (bag.audioCtx) { void bag.audioCtx.close().catch(() => {}); bag.audioCtx = null; }
  bag.stream?.getTracks().forEach((tr) => { try { tr.stop(); } catch { /* noop */ } });
  bag.stream = null; bag.rec = null;
}

async function uploadVoiceBlob(blob: Blob, durationSec: number, lang: VoiceLang) {
  if (blob.size === 0) return { errorKey: "empty_audio" };
  try {
    const fd = new FormData();
    const ext = blob.type.includes("mp4") ? "mp4" : "webm";
    fd.append("file", new File([blob], `voice.${ext}`, { type: blob.type || `audio/${ext}` }));
    fd.append("durationSeconds", String(Math.min(MAX_RECORD_SECONDS, Math.ceil(durationSec))));
    if (lang !== "auto") fd.append("language", lang);
    const res = await fetch("/api/transcribe", { method: "POST", body: fd });
    const data = (await res.json().catch(() => ({}))) as { text?: string; errorKey?: string };
    return !res.ok || !data.text ? { errorKey: data.errorKey ?? "generic_error" } : { text: data.text };
  } catch { return { errorKey: "network_error" }; }
}

function attachMeter(bag: RecorderBag, stream: MediaStream, setLevel: (v: number) => void) {
  try {
    const ctx = new AudioContext(); bag.audioCtx = ctx;
    const analyser = ctx.createAnalyser(); analyser.fftSize = 256;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);
    const tick = () => {
      analyser.getByteFrequencyData(data);
      setLevel(Math.min(1, data.reduce((a, b) => a + b, 0) / data.length / 90));
      bag.raf = requestAnimationFrame(tick);
    };
    tick();
  } catch { /* audio meter optional */ }
}

async function beginStreamRecording(p: {
  bag: RecorderBag; lang: VoiceLang; onTranscript: (t: string) => void;
  setState: (s: VoiceState) => void; setErrorKey: (k: string | null) => void;
  setElapsed: (n: number) => void; setLevel: (n: number) => void; stop: (cancel?: boolean) => void;
}) {
  const { bag } = p;
  p.setErrorKey(null); p.setState("asking_permission"); bag.chunks = []; bag.cancelled = false;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    bag.stream = stream; const mime = pickSupportedMime();
    const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    bag.rec = rec;
    rec.ondataavailable = (ev) => { if (ev.data.size > 0) bag.chunks.push(ev.data); };
    rec.onstop = async () => {
      const dur = (Date.now() - bag.startedAt) / 1000;
      const blob = new Blob(bag.chunks, { type: rec.mimeType || mime || "audio/webm" });
      const wasCancelled = bag.cancelled; resetBag(bag); p.setLevel(0);
      if (wasCancelled) return p.setState("ready");
      p.setState("transcribing");
      const out = await uploadVoiceBlob(blob, dur, p.lang);
      if (out.text) { p.onTranscript(out.text); p.setState("ready"); p.setErrorKey(null); }
      else { p.setErrorKey(out.errorKey ?? "generic_error"); p.setState("error"); }
    };
    bag.startedAt = Date.now(); p.setElapsed(0); p.setState("recording");
    rec.start(250); attachMeter(bag, stream, p.setLevel);
    bag.timer = setInterval(() => {
      const sec = Math.floor((Date.now() - bag.startedAt) / 1000);
      p.setElapsed(sec); if (sec >= MAX_RECORD_SECONDS) p.stop(false);
    }, 250);
  } catch (err) { resetBag(bag); p.setLevel(0); p.setErrorKey(mapMediaErrorKey(err)); p.setState("error"); }
}

export function useVoiceRecorder(onTranscript: (text: string) => void) {
  const [state, setState] = React.useState<VoiceState>("ready");
  const [errorKey, setErrorKey] = React.useState<string | null>(null);
  const [elapsed, setElapsed] = React.useState(0);
  const [level, setLevel] = React.useState(0);
  const [lang, setLangState] = React.useState<VoiceLang>(() => readStoredLang());
  const bagRef = React.useRef<RecorderBag>(emptyBag());
  const supported = React.useSyncExternalStore(() => () => {}, () => typeof MediaRecorder !== "undefined" && Boolean(navigator?.mediaDevices?.getUserMedia), () => true);

  React.useEffect(() => () => { resetBag(bagRef.current); }, []);
  const setLang = (next: VoiceLang) => { setLangState(next); try { window.localStorage.setItem(VOICE_LANG_STORAGE_KEY, next); } catch { /* noop */ } };
  const stopRecording = React.useCallback((cancel = false) => {
    const bag = bagRef.current; bag.cancelled = cancel;
    if (bag.rec && bag.rec.state !== "inactive") bag.rec.stop();
    else { resetBag(bag); setLevel(0); setState("ready"); }
  }, []);

  React.useEffect(() => {
    if (state !== "recording") return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); stopRecording(true); } };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [state, stopRecording]);

  const startRecording = () => beginStreamRecording({ bag: bagRef.current, lang, onTranscript, setState, setErrorKey, setElapsed, setLevel, stop: stopRecording });
  return { state, errorKey, elapsed, level, lang, setLang, supported, startRecording, stopRecording };
}
