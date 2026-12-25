"use client";

import * as React from "react";

export type VoiceLang = "auto" | "fr" | "ar" | "en";
export type VoiceState = "ready" | "asking_permission" | "recording" | "transcribing" | "error";

const VOICE_LANG_STORAGE_KEY = "gts_voice_lang";
const VOICE_LANG_EVENT = "gts-voice-lang-change";
const MAX_RECORD_SECONDS = 60;
const MIME_CANDIDATES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"] as const;

interface RecorderBag {
  rec: MediaRecorder | null; stream: MediaStream | null; chunks: Blob[];
  cancelled: boolean; unmounted: boolean; startedAt: number; attemptSeq: number;
  uploadAbort: AbortController | null;
  timer: ReturnType<typeof setInterval> | null; raf: number | null; audioCtx: AudioContext | null;
}

const emptyBag = (): RecorderBag => ({
  rec: null, stream: null, chunks: [], cancelled: false, unmounted: false, startedAt: 0, attemptSeq: 0,
  uploadAbort: null, timer: null, raf: null, audioCtx: null,
});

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

function stopTracks(stream: MediaStream | null) {
  stream?.getTracks().forEach((tr) => { try { tr.stop(); } catch { /* noop */ } });
}

function readLangSnapshot(): VoiceLang {
  try {
    const v = window.localStorage.getItem(VOICE_LANG_STORAGE_KEY);
    return v === "fr" || v === "ar" || v === "en" ? v : "auto";
  } catch { return "auto"; }
}

function subscribeLang(cb: () => void): () => void {
  window.addEventListener("storage", cb);
  window.addEventListener(VOICE_LANG_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(VOICE_LANG_EVENT, cb);
  };
}

function resetBag(bag: RecorderBag) {
  if (bag.timer) { clearInterval(bag.timer); bag.timer = null; }
  if (bag.raf) { cancelAnimationFrame(bag.raf); bag.raf = null; }
  if (bag.audioCtx) { void bag.audioCtx.close().catch(() => {}); bag.audioCtx = null; }
  stopTracks(bag.stream);
  bag.stream = null; bag.rec = null;
}

async function uploadVoiceBlob(bag: RecorderBag, blob: Blob, durationSec: number, lang: VoiceLang) {
  if (blob.size === 0) return { errorKey: "empty_audio" };
  const ctrl = new AbortController();
  bag.uploadAbort = ctrl;
  try {
    const fd = new FormData();
    const ext = blob.type.includes("mp4") ? "mp4" : "webm";
    fd.append("file", new File([blob], `voice.${ext}`, { type: blob.type || `audio/${ext}` }));
    fd.append("durationSeconds", String(Math.min(MAX_RECORD_SECONDS, Math.max(0.1, Number(durationSec.toFixed(2))))));
    if (lang !== "auto") fd.append("language", lang);
    const res = await fetch("/api/transcribe", { method: "POST", body: fd, signal: ctrl.signal });
    const data = (await res.json().catch(() => ({}))) as { text?: string; errorKey?: string };
    return !res.ok || !data.text ? { errorKey: data.errorKey ?? "generic_error" } : { text: data.text };
  } catch {
    return ctrl.signal.aborted ? { aborted: true } : { errorKey: "network_error" };
  } finally {
    if (bag.uploadAbort === ctrl) bag.uploadAbort = null;
  }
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
  bag: RecorderBag; lang: VoiceLang; onTranscriptRef: React.MutableRefObject<(t: string) => void>;
  setState: (s: VoiceState) => void; setErrorKey: (k: string | null) => void;
  setElapsed: (n: number) => void; setLevel: (n: number) => void; stop: (cancel?: boolean) => void;
}) {
  const { bag } = p;
  bag.attemptSeq += 1;
  const myAttempt = bag.attemptSeq;
  p.setErrorKey(null); p.setState("asking_permission"); bag.chunks = []; bag.cancelled = false;
  const isStale = () => bag.unmounted || bag.cancelled || bag.attemptSeq !== myAttempt;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    // Stop tracks immediately if panel closed, cancelled, or superseded by a newer recording attempt.
    if (isStale()) { stopTracks(stream); if (!bag.unmounted && bag.attemptSeq === myAttempt) p.setState("ready"); return; }
    bag.stream = stream; const mime = pickSupportedMime();
    const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    bag.rec = rec;
    rec.ondataavailable = (ev) => { if (ev.data.size > 0 && bag.attemptSeq === myAttempt) bag.chunks.push(ev.data); };
    rec.onstop = async () => {
      const dur = (Date.now() - bag.startedAt) / 1000;
      const blob = new Blob(bag.chunks, { type: rec.mimeType || mime || "audio/webm" });
      const skip = isStale();
      if (bag.attemptSeq === myAttempt) resetBag(bag);
      if (bag.unmounted || bag.attemptSeq !== myAttempt) return;
      p.setLevel(0);
      if (skip) return p.setState("ready");
      p.setState("transcribing");
      const out = await uploadVoiceBlob(bag, blob, dur, p.lang);
      if (isStale() || out.aborted) return;
      if (out.text) { p.onTranscriptRef.current(out.text); p.setState("ready"); p.setErrorKey(null); }
      else { p.setErrorKey(out.errorKey ?? "generic_error"); p.setState("error"); }
    };
    bag.startedAt = Date.now(); p.setElapsed(0); p.setState("recording");
    rec.start(250); attachMeter(bag, stream, p.setLevel);
    bag.timer = setInterval(() => {
      if (bag.attemptSeq !== myAttempt) return;
      const sec = Math.floor((Date.now() - bag.startedAt) / 1000);
      p.setElapsed(sec); if (sec >= MAX_RECORD_SECONDS) p.stop(false);
    }, 250);
  } catch (err) {
    if (bag.attemptSeq === myAttempt) resetBag(bag);
    if (!isStale()) { p.setLevel(0); p.setErrorKey(mapMediaErrorKey(err)); p.setState("error"); }
  }
}

function cancelActiveRecording(bag: RecorderBag, setLevel: (n: number) => void, setState: (s: VoiceState) => void) {
  bag.attemptSeq += 1;
  bag.uploadAbort?.abort();
  if (bag.rec) {
    bag.rec.onstop = null;
    if (bag.rec.state !== "inactive") { try { bag.rec.stop(); } catch { /* noop */ } }
  }
  resetBag(bag);
  if (!bag.unmounted) { setLevel(0); setState("ready"); }
}

export function useVoiceRecorder(onTranscript: (text: string) => void) {
  const [state, setState] = React.useState<VoiceState>("ready");
  const [errorKey, setErrorKey] = React.useState<string | null>(null);
  const [elapsed, setElapsed] = React.useState(0);
  const [level, setLevel] = React.useState(0);
  // A4: SSR-safe localStorage read with "auto" server snapshot so UI matches sent language.
  const lang = React.useSyncExternalStore<VoiceLang>(subscribeLang, readLangSnapshot, () => "auto");
  const supported = React.useSyncExternalStore(() => () => {}, () => typeof MediaRecorder !== "undefined" && Boolean(navigator?.mediaDevices?.getUserMedia), () => true);
  const bagRef = React.useRef<RecorderBag>(emptyBag());
  const onTranscriptRef = React.useRef(onTranscript);
  React.useEffect(() => { onTranscriptRef.current = onTranscript; }, [onTranscript]);

  // A1: Mark cancelled + unmounted BEFORE stopping tracks/recorder and abort any in-flight upload.
  React.useEffect(() => {
    const bag = bagRef.current;
    bag.unmounted = false;
    return () => {
      bag.unmounted = true;
      bag.cancelled = true;
      bag.attemptSeq += 1;
      bag.uploadAbort?.abort();
      if (bag.rec && bag.rec.state !== "inactive") { try { bag.rec.stop(); } catch { /* noop */ } }
      resetBag(bag);
    };
  }, []);

  const setLang = (next: VoiceLang) => {
    try { window.localStorage.setItem(VOICE_LANG_STORAGE_KEY, next); window.dispatchEvent(new Event(VOICE_LANG_EVENT)); } catch { /* noop */ }
  };
  const stopRecording = React.useCallback((cancel = false) => {
    const bag = bagRef.current; bag.cancelled = cancel;
    if (cancel) { cancelActiveRecording(bag, setLevel, setState); return; }
    if (bag.rec && bag.rec.state !== "inactive") bag.rec.stop();
    else { resetBag(bag); if (!bag.unmounted) { setLevel(0); setState("ready"); } }
  }, []);

  // A2: Escape cancels while BOTH asking_permission AND recording without closing the side panel.
  React.useEffect(() => {
    if (state !== "recording" && state !== "asking_permission") return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); stopRecording(true); } };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [state, stopRecording]);

  const startRecording = () => beginStreamRecording({ bag: bagRef.current, lang, onTranscriptRef, setState, setErrorKey, setElapsed, setLevel, stop: stopRecording });
  return { state, errorKey, elapsed, level, lang, setLang, supported, startRecording, stopRecording };
}
