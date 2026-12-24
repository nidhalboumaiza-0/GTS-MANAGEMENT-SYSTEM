"use client";

import { CalendarClock, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import type { EmailListItem } from "../../types";
import { getCategoryStyle, TONE_FILL } from "./category-style";
import { daysUntil, useMailDates } from "./mail-dates";

function KeyDate({ isoDay, kind, nowIso }: { isoDay: string; kind: "before" | "on"; nowIso: string }) {
  const t = useTranslations("emails.keyDate");
  const { day } = useMailDates();
  const days = daysUntil(isoDay, nowIso);
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
      <CalendarClock className="size-4 shrink-0" aria-hidden="true" />
      <span className="font-semibold">{t(kind, { date: day(isoDay) })}</span>
      {days !== null ? <span>({days < 0 ? t("past") : t("inDays", { days })})</span> : null}
    </p>
  );
}

/** Full-width band at the top of the pane: what kind of email this is, and until when. */
export function EmailStatusBand({ email, nowIso }: { email: EmailListItem; nowIso: string }) {
  const t = useTranslations("emails");
  const style = getCategoryStyle(email.category);
  const Icon = email.category ? style.icon : Sparkles;
  const label = email.category ? t(`aiCategories.${email.category}`) : t(email.aiStatus === "failed" ? "toCheck.aiFailedFinal" : "pane.notSorted");

  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b px-4 py-3 sm:px-6", TONE_FILL[style.tone])}>
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Icon className="size-5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </p>
      {email.deadline ? <KeyDate isoDay={email.deadline} kind={style.dateKind} nowIso={nowIso} /> : null}
    </div>
  );
}
