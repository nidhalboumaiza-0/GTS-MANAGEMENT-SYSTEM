"use client";

import * as React from "react";
import { ArrowUp, RotateCcw, Square } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ContextRingMeter } from "./context-ring-meter";
import { VoiceInputButton } from "./voice-input-button";

function insertAtCursor(current: string, insertion: string, start: number | null, end: number | null): string {
  const s = start ?? current.length;
  const e = end ?? current.length;
  const before = current.slice(0, s);
  const after = current.slice(e);
  const sepBefore = before.length > 0 && !/\s$/.test(before) ? " " : "";
  const sepAfter = after.length > 0 && !/^\s/.test(after) ? " " : "";
  return `${before}${sepBefore}${insertion}${sepAfter}${after}`;
}

function ComposerSendControl(p: {
  streaming: boolean;
  disabled: boolean;
  canSend: boolean;
  onStop: () => void;
  onSend: () => void;
}) {
  const t = useTranslations("assistant.composer");
  if (p.streaming) {
    return (
      <Button type="button" variant="destructive" onClick={p.onStop} aria-label={t("stop")} className="size-9 rounded-full p-0">
        <Square className="size-3.5 fill-current" aria-hidden="true" />
      </Button>
    );
  }
  return (
    <Button
      type="button"
      disabled={p.disabled || !p.canSend}
      onClick={p.onSend}
      aria-label={t("send")}
      className={cn("size-9 rounded-full p-0 transition-opacity", !p.canSend && "opacity-40")}
    >
      <ArrowUp className="size-4" aria-hidden="true" />
    </Button>
  );
}

function useComposerAutoResize(input: string) {
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const inputRef = React.useRef(input);
  React.useEffect(() => { inputRef.current = input; }, [input]);
  React.useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [input]);
  return { textareaRef, inputRef };
}

function ComposerBottomToolbar(p: {
  streaming: boolean; disabled: boolean; sttConfigured?: boolean; lastUserPrompt: string | null;
  usedTokens: number; limitTokens: number; compacting: boolean; justFolded: boolean; canSend: boolean;
  onTranscript: (t: string) => void; onRetry: () => void; onCompact: () => void; onStop: () => void; onSend: () => void;
}) {
  const t = useTranslations("assistant.composer");
  return (
    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 pt-1">
      <VoiceInputButton sttConfigured={Boolean(p.sttConfigured)} disabled={p.streaming || p.disabled} compact onTranscript={p.onTranscript} />
      <div className="flex items-center gap-1.5">
        <ContextRingMeter usedTokens={p.usedTokens} limitTokens={p.limitTokens} compacting={p.compacting} justFolded={p.justFolded} disabled={p.streaming} compact onCompact={p.onCompact} />
        {p.lastUserPrompt && !p.streaming ? (
          <Button type="button" size="sm" variant="ghost" onClick={p.onRetry} aria-label={t("retry")} title={t("retry")} className="h-8 w-8 rounded-full p-0 text-muted-foreground hover:text-foreground">
            <RotateCcw className="size-3.5" aria-hidden="true" />
          </Button>
        ) : null}
        <ComposerSendControl streaming={p.streaming} disabled={p.disabled} canSend={p.canSend} onStop={p.onStop} onSend={p.onSend} />
      </div>
    </div>
  );
}

export function ChatComposerBar(p: {
  input: string; streaming: boolean; disabled: boolean; sttConfigured?: boolean; lastUserPrompt: string | null;
  usedTokens: number; limitTokens: number; compacting: boolean; justFolded: boolean;
  onChange: (v: string) => void; onSend: () => void; onStop: () => void; onRetry: () => void; onCompact: () => void;
}) {
  const t = useTranslations("assistant.composer");
  const tv = useTranslations("assistant.voice");
  const { textareaRef, inputRef } = useComposerAutoResize(p.input);
  const [dictated, setDictated] = React.useState(false);

  const handleKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!p.streaming && p.input.trim()) { setDictated(false); p.onSend(); }
    }
  };
  const { onChange } = p;
  const handleTranscript = React.useCallback((text: string) => {
    const el = textareaRef.current;
    onChange(insertAtCursor(inputRef.current, text, el?.selectionStart ?? null, el?.selectionEnd ?? null));
    setDictated(true); el?.focus();
  }, [onChange, textareaRef, inputRef]);

  return (
    <div className="bg-background px-3 pb-3 pt-1 sm:px-6 sm:pb-4">
      <div className="mx-auto max-w-3xl space-y-1.5">
        {dictated ? <p className="px-2 text-xs text-warning-fg">{tv("verifyNote")}</p> : null}
        <div className="gts-chat-composer rounded-2xl border border-border bg-surface p-2.5 shadow-sm transition-[border-color,box-shadow] duration-fast sm:p-3">
          <textarea ref={textareaRef} dir="auto" rows={1} value={p.input} onChange={(e) => p.onChange(e.target.value)} onKeyDown={handleKey} placeholder={t("placeholder")} aria-label={t("placeholder")} disabled={p.disabled} className="max-h-40 min-h-10 w-full resize-none border-0 bg-transparent px-1.5 py-1 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus-visible:outline-none disabled:opacity-60" />
          <ComposerBottomToolbar streaming={p.streaming} disabled={p.disabled} sttConfigured={p.sttConfigured} lastUserPrompt={p.lastUserPrompt} usedTokens={p.usedTokens} limitTokens={p.limitTokens} compacting={p.compacting} justFolded={p.justFolded} canSend={Boolean(p.input.trim())} onTranscript={handleTranscript} onRetry={p.onRetry} onCompact={p.onCompact} onStop={p.onStop} onSend={() => { setDictated(false); p.onSend(); }} />
        </div>
        <p className="text-center text-xs text-muted-foreground">{t("disclaimer")}</p>
      </div>
    </div>
  );
}
