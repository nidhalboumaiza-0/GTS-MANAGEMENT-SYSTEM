"use client";

import * as React from "react";
import { Languages, RefreshCw, Sparkles } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { AppLocale } from "@/i18n/routing";
import { translateUniversityAction } from "../ai-actions";
import type { UniversityTranslationRecord } from "../ai/schemas";

function TranslationBody({ current }: { current: UniversityTranslationRecord }) {
  const ta = useTranslations("universities.aiCatalog");
  const format = useFormatter();
  return (
    <div dir={current.locale === "ar" ? "rtl" : "ltr"} className="space-y-2">
      <p className="text-xs text-muted-foreground">{ta("translatedAtMeta", { date: format.dateTime(new Date(current.translatedAt), { dateStyle: "medium", timeZone: "Africa/Tunis" }) })}</p>
      {current.howToApply ? <div><p className="font-medium">{ta("howToApplyHeading")}</p><p className="whitespace-pre-wrap text-muted-foreground">{current.howToApply}</p></div> : null}
      {current.languageRequirement ? <div><p className="font-medium">{ta("languageHeading")}</p><p className="whitespace-pre-wrap text-muted-foreground">{current.languageRequirement}</p></div> : null}
      {current.requiredDocuments.length > 0 ? <div><p className="font-medium">{ta("documentsHeading")}</p><ul className="list-disc ps-5 text-muted-foreground">{current.requiredDocuments.map((d, i) => <li key={i}>{d}</li>)}</ul></div> : null}
    </div>
  );
}

function OriginalPreview({ original }: { original: { howToApply: string | null; languageRequirement: string | null; requiredDocuments: string[] } }) {
  return (
    <div className="space-y-2 rounded-control border border-border bg-surface-subtle p-3 text-xs">
      {original.howToApply ? <p className="whitespace-pre-wrap">{original.howToApply}</p> : null}
      {original.languageRequirement ? <p className="whitespace-pre-wrap">{original.languageRequirement}</p> : null}
      {original.requiredDocuments.length > 0 ? <ul className="list-disc ps-5">{original.requiredDocuments.map((d, i) => <li key={i}>{d}</li>)}</ul> : null}
    </div>
  );
}

function TranslationHeaderControls(p: {
  activeLang: "fr" | "ar"; current: UniversityTranslationRecord | null; showOriginal: boolean; busy: boolean;
  onTranslate: (target: "fr" | "ar", force: boolean) => void; onToggleOriginal: () => void;
}) {
  const ta = useTranslations("universities.aiCatalog");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" size="sm" variant={p.activeLang === "fr" ? "default" : "outline"} disabled={p.busy} onClick={() => p.onTranslate("fr", false)}>{ta("translateFr")}</Button>
      <Button type="button" size="sm" variant={p.activeLang === "ar" ? "default" : "outline"} disabled={p.busy} onClick={() => p.onTranslate("ar", false)}>{ta("translateAr")}</Button>
      {p.current ? <Button type="button" size="sm" variant="ghost" onClick={p.onToggleOriginal}>{ta(p.showOriginal ? "showTranslation" : "showOriginal")}</Button> : null}
      {p.current?.isOutOfDate ? <Button type="button" size="sm" variant="outline" disabled={p.busy} onClick={() => p.onTranslate(p.activeLang, true)}><RefreshCw className="size-3.5" aria-hidden="true" /><span>{ta("refreshTranslation")}</span></Button> : null}
    </div>
  );
}

function TranslationError({ errorKey }: { errorKey: string | null }) {
  const ta = useTranslations("universities.aiCatalog");
  if (!errorKey) return null;
  const msg = ta.has(`errors.${errorKey}`) ? ta(`errors.${errorKey}`) : ta("errors.actionFailed");
  return <p role="alert" className="text-xs font-medium text-danger-fg">{msg}</p>;
}

function TranslationStatusBadges({ current }: { current: UniversityTranslationRecord | null }) {
  const ta = useTranslations("universities.aiCatalog");
  if (!current) return null;
  return (
    <>
      <Badge tone="info"><Sparkles className="size-3" aria-hidden="true" /><span>{ta("aiBadge")}</span></Badge>
      {current.isOutOfDate ? <Badge tone="warning">{ta("outOfDate")}</Badge> : null}
    </>
  );
}

function hasOriginalContent(o: { howToApply: string | null; languageRequirement: string | null; requiredDocuments: string[] }) {
  return Boolean(o.howToApply || o.languageRequirement || o.requiredDocuments.length > 0);
}

export function UniversityTranslationCard({
  universityId, initialTranslations, original,
}: {
  universityId: string; initialTranslations: UniversityTranslationRecord[];
  original: { howToApply: string | null; languageRequirement: string | null; requiredDocuments: string[] };
}) {
  const ta = useTranslations("universities.aiCatalog");
  const locale = useLocale() as AppLocale;
  const [items, setItems] = React.useState(initialTranslations);
  const [activeLang, setActiveLang] = React.useState<"fr" | "ar">(locale === "ar" ? "ar" : "fr");
  const [showOriginal, setShowOriginal] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [errorKey, setErrorKey] = React.useState<string | null>(null);

  if (!hasOriginalContent(original)) return null;
  const current = items.find((tr) => tr.locale === activeLang) ?? null;

  const runTranslate = async (target: "fr" | "ar", forceRefresh: boolean) => {
    setBusy(true); setErrorKey(null); setActiveLang(target); setShowOriginal(false);
    const res = await translateUniversityAction({ universityId, targetLocale: target, forceRefresh, locale });
    setBusy(false);
    if (!res.ok || !res.translation) return setErrorKey(res.errorKey ?? "actionFailed");
    setItems((prev) => [...prev.filter((x) => x.locale !== target), res.translation!]);
  };

  return (
    <Card>
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle className="flex items-center gap-2 text-base">
          <Languages className="size-4 text-primary" aria-hidden="true" /><span>{ta("translationTitle")}</span>
          <TranslationStatusBadges current={current} />
        </CardTitle>
        <TranslationHeaderControls activeLang={activeLang} current={current} showOriginal={showOriginal} busy={busy} onTranslate={(t, f) => void runTranslate(t, f)} onToggleOriginal={() => setShowOriginal((v) => !v)} />
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <TranslationError errorKey={errorKey} />
        {busy ? <p className="text-xs text-muted-foreground">{ta("translating")}</p> : null}
        {!current && !busy ? <p className="text-xs text-muted-foreground">{ta("translationEmptyHint")}</p> : null}
        {current && !showOriginal ? <TranslationBody current={current} /> : null}
        {showOriginal ? <OriginalPreview original={original} /> : null}
      </CardContent>
    </Card>
  );
}
