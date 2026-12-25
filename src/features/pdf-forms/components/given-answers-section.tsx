"use client";

import * as React from "react";
import { ChevronDown, ChevronUp, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export interface AnswerMeta {
  label: string;
  inputType: "text" | "date" | "choice";
  options?: string[];
}

function GivenAnswerRow({
  answerKey, val, meta, onOverride, onRemove,
}: {
  answerKey: string; val: string; meta?: AnswerMeta;
  onOverride: (key: string, value: string) => void; onRemove: (key: string) => void;
}) {
  const t = useTranslations("pdfForms.workspace");
  return (
    <div className="flex flex-col gap-2 py-2 sm:flex-row sm:items-center sm:justify-between">
      <label htmlFor={`ans-${answerKey}`} className="min-w-0 flex-1 text-xs font-medium text-foreground">{meta?.label ?? answerKey}</label>
      <div className="flex flex-wrap items-center gap-1.5 sm:max-w-md sm:justify-end">
        {meta?.options && meta.options.length > 0 ? (
          meta.options.map((opt) => (
            <button key={opt} type="button" onClick={() => onOverride(answerKey, opt)} className={val === opt ? "rounded-control border border-primary bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground" : "rounded-control border border-border-strong bg-surface px-2.5 py-1 text-xs font-medium text-foreground hover:bg-surface-subtle"}>{opt}</button>
          ))
        ) : (
          <Input id={`ans-${answerKey}`} type="text" dir={meta?.inputType === "date" ? "ltr" : undefined} value={val} onChange={(e) => onOverride(answerKey, e.target.value)} placeholder={t(meta?.inputType === "date" ? "dateInputPlaceholder" : "answerInputPlaceholder")} className="h-8 w-52 text-xs" />
        )}
        <Button type="button" size="sm" variant="ghost" className="h-8 px-2 text-xs text-muted-foreground hover:text-danger-fg" onClick={() => onRemove(answerKey)} title={t("removeAnswer")} aria-label={t("removeAnswer")}>
          <RotateCcw className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

export function GivenAnswersSection({
  overrides, metaMap, onOverride, onRemove,
}: {
  overrides: Record<string, string>; metaMap: Record<string, AnswerMeta>;
  onOverride: (key: string, value: string) => void; onRemove: (key: string) => void;
}) {
  const t = useTranslations("pdfForms.workspace");
  const [open, setOpen] = React.useState(false);
  const entries = Object.entries(overrides).filter(([, v]) => v.trim().length > 0);
  if (entries.length === 0) return null;
  return (
    <div className="rounded-control border border-border bg-surface-subtle">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-start text-sm font-medium text-foreground hover:bg-surface">
        <span>{t("givenAnswersTitle", { count: entries.length })}</span>
        {open ? <ChevronUp className="size-4 shrink-0" aria-hidden="true" /> : <ChevronDown className="size-4 shrink-0" aria-hidden="true" />}
      </button>
      {open ? (
        <div className="divide-y divide-border border-t border-border px-3 py-2">
          {entries.map(([key, val]) => <GivenAnswerRow key={key} answerKey={key} val={val} meta={metaMap[key]} onOverride={onOverride} onRemove={onRemove} />)}
        </div>
      ) : null}
    </div>
  );
}
