"use client";

import { Briefcase, CalendarDays, Clock, Euro, GraduationCap, Languages } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { AppLocale } from "@/i18n/routing";
import { formatIntakeMonthsList, normalizeTuitionText } from "../helpers";
import type { TrainingProgrammeItem } from "../types";

function TuitionDisplay({ text }: { text: string | null }) {
  const t = useTranslations("trainingCentres.programmes");
  const clean = normalizeTuitionText(text);
  if (!clean) {
    return <span className="text-xs italic text-muted-foreground">{t("tuitionUnknown")}</span>;
  }
  return <span className="text-xs font-medium text-foreground" dir="ltr">{clean}</span>;
}

function ProgrammeCardMobile({ p }: { p: TrainingProgrammeItem }) {
  const t = useTranslations("trainingCentres.programmes");
  const locale = useLocale() as AppLocale;
  const intakes = formatIntakeMonthsList(p.intakeMonths, locale);

  return (
    <li className="space-y-2.5 p-4">
      <div className="min-w-0 space-y-1">
        <p dir="auto" className="break-words font-semibold text-foreground">{p.name}</p>
        {p.diplomaName ? <p dir="auto" className="break-words text-xs text-muted-foreground">{p.diplomaName}</p> : null}
        <div className="flex flex-wrap items-center gap-1.5">
          {p.eqfLevel ? <Badge tone="info"><GraduationCap className="size-3 shrink-0" aria-hidden="true" /><span>{t("eqfBadge", { level: p.eqfLevel })}</span></Badge> : null}
          {p.studyFieldName ? <Badge tone="neutral" className="max-w-full whitespace-normal break-words text-start">{p.studyFieldName}</Badge> : null}
        </div>
      </div>
      {p.isApprenticeship ? (
        <div className="rounded-control border border-primary-border bg-primary-subtle px-2.5 py-1.5 text-xs text-foreground">
          <span className="inline-flex items-center gap-1 font-medium"><Briefcase className="size-3.5" aria-hidden="true" />{t("apprenticeshipYes")}</span>
          <span className="block text-muted-foreground">{t("apprenticeshipNote")}</span>
        </div>
      ) : null}
      <dl className="grid grid-cols-1 gap-1.5 text-xs">
        {p.durationMonths ? <div className="flex items-center gap-1.5"><Clock className="size-3.5 text-muted-foreground" aria-hidden="true" /><span>{t("durationMonths", { months: p.durationMonths })}</span></div> : null}
        {p.teachingLanguage ? <div className="flex items-center gap-1.5"><Languages className="size-3.5 text-muted-foreground" aria-hidden="true" /><span>{p.teachingLanguage}</span></div> : null}
        {intakes.length > 0 ? <div className="flex items-center gap-1.5"><CalendarDays className="size-3.5 text-muted-foreground" aria-hidden="true" /><span>{intakes.join(", ")}</span></div> : null}
        {p.applicationDeadlineText ? <div className="text-muted-foreground"><strong className="text-foreground">{t("deadline")}:</strong> {p.applicationDeadlineText}</div> : null}
        <div className="flex items-start gap-1.5"><Euro className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" /><TuitionDisplay text={p.tuitionText} /></div>
      </dl>
    </li>
  );
}

function ProgrammeRowDesktop({ p }: { p: TrainingProgrammeItem }) {
  const t = useTranslations("trainingCentres.programmes");
  const locale = useLocale() as AppLocale;
  const intakes = formatIntakeMonthsList(p.intakeMonths, locale);
  return (
    <tr className="align-top transition-colors duration-fast hover:bg-surface-subtle/50">
      <td className="px-4 py-3">
        <p dir="auto" className="font-medium text-foreground">{p.name}</p>
        {p.diplomaName ? <p dir="auto" className="text-xs text-muted-foreground">{p.diplomaName}</p> : null}
        {p.studyFieldName ? <Badge tone="neutral" className="mt-1">{p.studyFieldName}</Badge> : null}
      </td>
      <td className="px-3 py-3 text-xs tabular-nums">{p.eqfLevel ? t("eqfBadge", { level: p.eqfLevel }) : "—"}</td>
      <td className="px-3 py-3 text-xs tabular-nums">{p.durationMonths ? t("durationMonths", { months: p.durationMonths }) : "—"}</td>
      <td className="px-3 py-3 text-xs">{p.teachingLanguage ?? "—"}</td>
      <td className="px-3 py-3 text-xs">
        {p.isApprenticeship ? (
          <div className="space-y-0.5">
            <Badge tone="info"><Briefcase className="size-3" aria-hidden="true" /><span>{t("apprenticeshipYes")}</span></Badge>
            <p className="max-w-44 text-muted-foreground">{t("apprenticeshipNote")}</p>
          </div>
        ) : p.isApprenticeship === false ? t("apprenticeshipNo") : "—"}
      </td>
      <td className="px-3 py-3 text-xs">
        {intakes.length > 0 ? <p>{intakes.join(", ")}</p> : <p className="text-muted-foreground">—</p>}
        {p.applicationDeadlineText ? <p className="mt-0.5 text-muted-foreground">{p.applicationDeadlineText}</p> : null}
      </td>
      <td className="max-w-60 px-4 py-3"><TuitionDisplay text={p.tuitionText} /></td>
    </tr>
  );
}

export function TrainingProgrammesCard({ programmes }: { programmes: TrainingProgrammeItem[] }) {
  const t = useTranslations("trainingCentres.programmes");
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{t("heading", { count: programmes.length })}</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {programmes.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">{t("empty")}</p>
        ) : (
          <>
            <ul className="divide-y divide-border md:hidden">
              {programmes.map((p) => <ProgrammeCardMobile key={p.id} p={p} />)}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-start text-sm">
                <thead className="border-b border-border bg-surface-subtle/50 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 text-start font-medium">{t("colName")}</th>
                    <th className="px-3 py-2.5 text-start font-medium">{t("colEqf")}</th>
                    <th className="px-3 py-2.5 text-start font-medium">{t("colDuration")}</th>
                    <th className="px-3 py-2.5 text-start font-medium">{t("colLanguage")}</th>
                    <th className="px-3 py-2.5 text-start font-medium">{t("colApprenticeship")}</th>
                    <th className="px-3 py-2.5 text-start font-medium">{t("colIntake")}</th>
                    <th className="px-4 py-2.5 text-start font-medium">{t("colTuition")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {programmes.map((p) => <ProgrammeRowDesktop key={p.id} p={p} />)}
                </tbody>
              </table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
