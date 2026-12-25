"use client";

import * as React from "react";
import { AlertCircle, Loader2, Mic, Square, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useVoiceRecorder, type VoiceLang, type VoiceState } from "./use-voice-recorder";

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.min(60, Math.floor(sec)));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function RecordingControls({ elapsed, level, onStop }: { elapsed: number; level: number; onStop: (cancel?: boolean) => void }) {
  const t = useTranslations("assistant.voice");
  return (
    <div role="status" className="inline-flex items-center gap-1.5 rounded-control border border-danger-border bg-danger-bg px-2 py-1 text-xs text-danger-fg">
      <span className="inline-flex h-3 w-8 items-end gap-0.5 motion-reduce:hidden" aria-hidden="true">
        {[0.35, 0.7, 1, 0.55].map((mul, i) => <span key={i} className="w-1.5 rounded-sm bg-danger transition-all" style={{ height: `${Math.max(20, Math.round(level * mul * 100))}%` }} />)}
      </span>
      <span className="tabular-nums font-medium">{formatTimer(elapsed)} / 01:00</span>
      <Button type="button" size="sm" variant="destructive" className="h-6 px-2 text-xs" onClick={() => onStop(false)}><Square className="size-3" aria-hidden="true" /><span>{t("stop")}</span></Button>
      <Button type="button" size="sm" variant="ghost" className="h-6 px-1.5 text-xs" onClick={() => onStop(true)}><X className="size-3" aria-hidden="true" /><span>{t("cancel")}</span></Button>
    </div>
  );
}

function IdleVoiceButton({ state, sttConfigured, disabled, onStart }: { state: VoiceState; sttConfigured: boolean; disabled?: boolean; onStart: () => void }) {
  const t = useTranslations("assistant.voice");
  const busy = state === "asking_permission" || state === "transcribing";
  const labelKey = state === "asking_permission" ? "askingPermission" : state === "transcribing" ? "transcribing" : !sttConfigured ? "notConfiguredShort" : "record";
  return (
    <Button
      type="button" size="sm" variant="outline"
      disabled={disabled || !sttConfigured || busy}
      onClick={onStart}
      title={!sttConfigured ? t("errors.not_configured") : t("recordTooltip")}
      aria-label={t(state === "transcribing" ? "transcribing" : "record")}
    >
      {busy ? <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Mic className="size-3.5" aria-hidden="true" />}
      <span>{t(labelKey)}</span>
    </Button>
  );
}

export function VoiceInputButton({ sttConfigured, disabled, onTranscript }: { sttConfigured: boolean; disabled?: boolean; onTranscript: (text: string) => void }) {
  const t = useTranslations("assistant.voice");
  const v = useVoiceRecorder(onTranscript);
  if (!v.supported) return <span className="text-xs text-muted-foreground">{t("browserUnsupported")}</span>;
  const langDisabled = v.state === "recording" || v.state === "transcribing" || !sttConfigured;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <select aria-label={t("languageLabel")} value={v.lang} onChange={(e) => v.setLang(e.target.value as VoiceLang)} disabled={langDisabled} className="h-8 rounded-control border border-border bg-surface px-1.5 text-xs text-foreground">
        <option value="auto">{t("langs.auto")}</option>
        <option value="fr">{t("langs.fr")}</option>
        <option value="ar">{t("langs.ar")}</option>
        <option value="en">{t("langs.en")}</option>
      </select>
      {v.state === "recording" ? <RecordingControls elapsed={v.elapsed} level={v.level} onStop={v.stopRecording} /> : <IdleVoiceButton state={v.state} sttConfigured={sttConfigured} disabled={disabled} onStart={() => void v.startRecording()} />}
      {v.errorKey ? <span role="alert" className="inline-flex items-center gap-1 text-xs font-medium text-danger-fg"><AlertCircle className="size-3.5 shrink-0" aria-hidden="true" /><span>{t(`errors.${v.errorKey}`)}</span></span> : null}
    </div>
  );
}
