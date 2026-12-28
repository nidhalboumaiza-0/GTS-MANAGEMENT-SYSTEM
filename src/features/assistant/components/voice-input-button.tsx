"use client";

import * as React from "react";
import { AlertCircle, Loader2, Mic, Square, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useVoiceRecorder, type VoiceLang, type VoiceState } from "./use-voice-recorder";

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.min(60, Math.floor(sec)));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function RecordingControls({ elapsed, level, onStop }: { elapsed: number; level: number; onStop: (cancel?: boolean) => void }) {
  const t = useTranslations("assistant.voice");
  return (
    <div role="status" className="inline-flex items-center gap-1.5 rounded-full border border-danger-border bg-danger-bg px-2.5 py-1 text-xs text-danger-fg">
      <span className="inline-flex h-3 w-7 items-end gap-0.5 motion-reduce:hidden" aria-hidden="true">
        {[0.35, 0.7, 1, 0.55].map((mul, i) => <span key={i} className="w-1 rounded-sm bg-danger transition-all" style={{ height: `${Math.max(20, Math.round(level * mul * 100))}%` }} />)}
      </span>
      <span className="tabular-nums font-medium">{formatTimer(elapsed)} / 01:00</span>
      <Button type="button" size="sm" variant="destructive" className="h-6 rounded-full px-2 text-xs" onClick={() => onStop(false)}><Square className="size-3" aria-hidden="true" /><span>{t("stop")}</span></Button>
      <Button type="button" size="sm" variant="ghost" className="h-6 rounded-full px-1.5 text-xs" onClick={() => onStop(true)}><X className="size-3" aria-hidden="true" /><span>{t("cancel")}</span></Button>
    </div>
  );
}

function resolveVoiceLabelKey(state: VoiceState, sttConfigured: boolean, compact?: boolean) {
  if (state === "asking_permission") return "askingPermission";
  if (state === "transcribing") return "transcribing";
  if (sttConfigured) return "record";
  return compact ? "notConfiguredTiny" : "notConfiguredShort";
}

function IdleVoiceButton({ state, sttConfigured, disabled, compact, onStart }: { state: VoiceState; sttConfigured: boolean; disabled?: boolean; compact?: boolean; onStart: () => void }) {
  const t = useTranslations("assistant.voice");
  const busy = state === "asking_permission" || state === "transcribing";
  const labelKey = resolveVoiceLabelKey(state, sttConfigured, compact);
  return (
    <Button
      type="button" size="sm" variant={compact ? "ghost" : "outline"}
      disabled={disabled || !sttConfigured || busy}
      onClick={onStart}
      title={!sttConfigured ? t("errors.not_configured") : t("recordTooltip")}
      aria-label={t(state === "transcribing" ? "transcribing" : "record")}
      className={cn(compact && "h-8 rounded-full px-2.5 text-xs text-muted-foreground hover:text-foreground")}
    >
      {busy ? <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Mic className="size-4" aria-hidden="true" />}
      <span>{t(labelKey)}</span>
    </Button>
  );
}

export function VoiceInputButton({ sttConfigured, disabled, compact, onTranscript }: { sttConfigured: boolean; disabled?: boolean; compact?: boolean; onTranscript: (text: string) => void }) {
  const t = useTranslations("assistant.voice");
  const v = useVoiceRecorder(onTranscript);
  if (!v.supported) return <span className="text-xs text-muted-foreground">{t("browserUnsupported")}</span>;
  const langDisabled = v.state === "recording" || v.state === "transcribing" || !sttConfigured;
  return (
    <div className="flex flex-wrap items-center gap-1">
      {v.state === "recording" ? (
        <RecordingControls elapsed={v.elapsed} level={v.level} onStop={v.stopRecording} />
      ) : (
        <IdleVoiceButton state={v.state} sttConfigured={sttConfigured} disabled={disabled} compact={compact} onStart={() => void v.startRecording()} />
      )}
      {v.state !== "recording" ? (
        <select
          aria-label={t("languageLabel")}
          value={v.lang}
          onChange={(e) => v.setLang(e.target.value as VoiceLang)}
          disabled={langDisabled}
          className={cn(
            "w-auto max-w-28 text-xs text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50",
            compact ? "h-7 rounded-full border border-transparent bg-transparent px-1.5 hover:bg-muted" : "h-8 rounded-control border border-border bg-surface px-1.5 text-foreground",
          )}
        >
          <option value="auto">{t("langs.auto")}</option>
          <option value="fr">{t("langs.fr")}</option>
          <option value="ar">{t("langs.ar")}</option>
          <option value="en">{t("langs.en")}</option>
        </select>
      ) : null}
      {v.errorKey ? <span role="alert" className="inline-flex items-center gap-1 text-xs font-medium text-danger-fg"><AlertCircle className="size-3.5 shrink-0" aria-hidden="true" /><span>{t(`errors.${v.errorKey}`)}</span></span> : null}
    </div>
  );
}
