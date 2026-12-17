"use client";

import { AlertTriangle, ArrowUpRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { FileStatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CountryLabel } from "@/components/ui/country-flag";
import { Link } from "@/i18n/navigation";
import type { DuplicateStudentMatch } from "../types";

function DuplicateMatchRow({ m }: { m: DuplicateStudentMatch }) {
  const t = useTranslations("students");
  return (
    <li className="flex flex-col gap-2 rounded-control border border-warning-border bg-surface p-3 text-foreground sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/students/${m.id}`} className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline">
            <span>{m.fullName}</span>
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
          {m.nameAr ? <span className="text-xs text-muted-foreground" dir="rtl">{m.nameAr}</span> : null}
          <FileStatusBadge status={m.status} />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <CountryLabel code={m.countryCode} name={m.countryName} size="sm" />
          <span aria-hidden="true">·</span>
          <span>{m.levelName}</span>
          <span aria-hidden="true">·</span>
          <span className="font-medium text-warning-fg">{m.reasons.map((r) => t(`duplicates.reasons.${r}`)).join(", ")}</span>
        </div>
      </div>
    </li>
  );
}

export function DuplicateWarningBanner({
  matches,
  pendingSubmitConfirm,
  saving,
  onContinueAnyway,
}: {
  matches: DuplicateStudentMatch[];
  pendingSubmitConfirm: boolean;
  saving: boolean;
  onContinueAnyway?: () => void;
}) {
  const t = useTranslations("students");
  if (matches.length === 0) return null;

  return (
    <div role="alert" data-slot="duplicate-warning" className="space-y-3 rounded-card border border-warning-border bg-warning-bg p-4 text-sm text-warning-fg">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="font-semibold">{t("duplicates.title")}</p>
          <p className="text-xs">{t("duplicates.description")}</p>
        </div>
      </div>
      <ul className="space-y-2">
        {matches.map((m) => <DuplicateMatchRow key={m.id} m={m} />)}
      </ul>
      {pendingSubmitConfirm && onContinueAnyway ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-warning-border pt-3">
          <span className="text-xs font-medium">{t("duplicates.confirmHint")}</span>
          <Button type="button" variant="secondary" disabled={saving} onClick={onContinueAnyway}>{t("duplicates.continueAnyway")}</Button>
        </div>
      ) : null}
    </div>
  );
}
