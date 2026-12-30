"use client";

import { AlertCircle, AlertTriangle, Banknote, CheckCircle2, Clock, FileWarning, Stamp } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress-bar";
import { StatusBand } from "@/components/ui/status-band";
import type { z } from "zod";
import type { portalVisaResponseSchema } from "../schemas";

type VisaFiles = z.infer<typeof portalVisaResponseSchema>["visaFiles"];

function pickLocaleName(locale: string, fr: string, en: string, ar: string) {
  return locale === "ar" ? ar : locale === "en" ? en : fr;
}

function visaDocMeta(status: string) {
  if (status === "validated") return { tone: "success" as const, icon: CheckCircle2 };
  if (status === "rejected") return { tone: "danger" as const, icon: AlertCircle };
  if (status === "missing") return { tone: "warning" as const, icon: FileWarning };
  return { tone: "info" as const, icon: Clock };
}

function splitVisaTitle(rawTitle: string): { main: string; detail: string | null } {
  const match = rawTitle.match(/^(.+?)\s*\(([^()]+)\)\s*$/);
  if (!match) return { main: rawTitle, detail: null };
  return { main: match[1].trim(), detail: match[2].trim() };
}

function parseNumberedSteps(raw: string): string[] | null {
  const parts = raw.split(/(?:^|\s)\d+[\).]\s+/).map((s) => s.trim()).filter(Boolean);
  return parts.length >= 2 ? parts : null;
}

function VisaFactsRow({ fees, processingTime }: { fees: string | null; processingTime: string | null }) {
  const t = useTranslations("portal.visa");
  if (!fees && !processingTime) return null;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {fees ? (
        <div className="flex items-start gap-2.5 rounded-control border border-border bg-surface-subtle p-3.5">
          <Banknote className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs font-medium text-muted-foreground">{t("fees")}</p>
            <p dir="auto" className="text-sm font-semibold leading-snug text-foreground">{fees}</p>
          </div>
        </div>
      ) : null}
      {processingTime ? (
        <div className="flex items-start gap-2.5 rounded-control border border-border bg-surface-subtle p-3.5">
          <Clock className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs font-medium text-muted-foreground">{t("processingTime")}</p>
            <p dir="auto" className="text-sm font-semibold leading-snug text-foreground">{processingTime}</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function VisaStepsBox({ steps }: { steps: string }) {
  const t = useTranslations("portal.visa");
  const parsed = parseNumberedSteps(steps);
  return (
    <div className="space-y-3 rounded-control border border-border bg-surface-subtle/50 p-4">
      <h3 className="text-sm font-semibold text-foreground">{t("steps")}</h3>
      {parsed ? (
        <ol className="space-y-2.5">
          {parsed.map((item, idx) => (
            <li key={`${idx}-${item.slice(0, 12)}`} className="flex items-start gap-3 text-sm leading-relaxed text-muted-foreground">
              <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-subtle text-xs font-bold tabular-nums text-primary" aria-hidden="true">
                {idx + 1}
              </span>
              <span dir="auto" className="min-w-0 text-foreground">{item}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p dir="auto" className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{steps}</p>
      )}
    </div>
  );
}

function VisaFileCard({ vf }: { vf: VisaFiles[number] }) {
  const t = useTranslations("portal.visa");
  const tDoc = useTranslations("portal.documents.status");
  const locale = useLocale();
  const validated = vf.documents.filter((d) => d.status === "validated").length;
  const { main, detail } = splitVisaTitle(vf.visaName || t("defaultVisaTitle"));

  return (
    <Card className="overflow-hidden">
      <StatusBand tone={vf.verified ? "success" : "warning"} icon={vf.verified ? CheckCircle2 : AlertTriangle} label={t(vf.verified ? "verified" : "confirmWithAgency")} className="py-2" />
      <CardContent className="space-y-5 p-4 sm:p-6">
        <div className="space-y-1.5">
          <CountryLabel code={vf.countryCode} name={pickLocaleName(locale, vf.countryNameFr, vf.countryNameEn, vf.countryNameAr)} size="sm" />
          <h2 className="text-lg font-semibold leading-snug text-foreground sm:text-xl">{main}</h2>
          {detail ? <p dir="auto" className="text-sm text-muted-foreground">{detail}</p> : null}
        </div>
        <VisaFactsRow fees={vf.fees} processingTime={vf.processingTime} />
        {vf.documents.length > 0 ? <ProgressBar value={validated} max={vf.documents.length} label={tDoc("validated")} tone={validated === vf.documents.length ? "success" : "primary"} /> : null}
        {vf.steps ? <VisaStepsBox steps={vf.steps} /> : null}
        {vf.documents.length > 0 ? (
          <ul className="divide-y divide-border border-t border-border">
            {vf.documents.map((d, di) => {
              const { tone, icon: Icon } = visaDocMeta(d.status);
              return (
                <li key={`${d.nameEn}-${di}`} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <span className="font-medium text-foreground">{pickLocaleName(locale, d.nameFr, d.nameEn, d.nameAr)}</span>
                  <Badge tone={tone} className="gap-1">
                    <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>{tDoc(d.status)}</span>
                  </Badge>
                </li>
              );
            })}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function PortalVisaView({ visaFiles }: { visaFiles: VisaFiles }) {
  const t = useTranslations("portal.visa");
  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{t("title")}</h1>
        <p className="text-sm text-muted-foreground sm:text-base">{t("subtitle")}</p>
      </div>
      {visaFiles.length === 0 ? (
        <EmptyState icon={<Stamp className="size-6" aria-hidden="true" />} title={t("emptyTitle")} description={t("emptyDescription")} />
      ) : (
        <div className="space-y-5">{visaFiles.map((vf, idx) => <VisaFileCard key={`${vf.countryCode}-${idx}`} vf={vf} />)}</div>
      )}
    </div>
  );
}
