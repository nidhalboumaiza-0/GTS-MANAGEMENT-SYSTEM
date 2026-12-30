"use client";

import { AlertTriangle, CheckCircle2, Clock, Stamp } from "lucide-react";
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

function visaDocTone(status: string) {
  if (status === "validated") return "success" as const;
  if (status === "rejected") return "danger" as const;
  if (status === "missing") return "warning" as const;
  return "info" as const;
}

function VisaFactsRow({ fees, processingTime }: { fees: string | null; processingTime: string | null }) {
  const t = useTranslations("portal.visa");
  if (!fees && !processingTime) return null;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {fees ? <div className="rounded-control border border-border bg-surface-subtle p-3.5"><p className="text-xs font-medium text-muted-foreground">{t("fees")}</p><p className="mt-0.5 text-sm font-semibold text-foreground">{fees}</p></div> : null}
      {processingTime ? <div className="rounded-control border border-border bg-surface-subtle p-3.5"><p className="text-xs font-medium text-muted-foreground">{t("processingTime")}</p><p className="mt-0.5 inline-flex items-center gap-1.5 text-sm font-semibold text-foreground"><Clock className="size-3.5 shrink-0 text-primary" aria-hidden="true" /><span>{processingTime}</span></p></div> : null}
    </div>
  );
}

function VisaFileCard({ vf }: { vf: VisaFiles[number] }) {
  const t = useTranslations("portal.visa");
  const tDoc = useTranslations("portal.documents.status");
  const locale = useLocale();
  const validated = vf.documents.filter((d) => d.status === "validated").length;

  return (
    <Card className="overflow-hidden">
      <StatusBand tone={vf.verified ? "success" : "warning"} icon={vf.verified ? CheckCircle2 : AlertTriangle} label={t(vf.verified ? "verified" : "confirmWithAgency")} className="py-2" />
      <CardContent className="space-y-5 p-5 sm:p-6">
        <div className="space-y-1.5">
          <CountryLabel code={vf.countryCode} name={pickLocaleName(locale, vf.countryNameFr, vf.countryNameEn, vf.countryNameAr)} size="sm" />
          <h2 className="text-xl font-semibold text-foreground">{vf.visaName || t("defaultVisaTitle")}</h2>
        </div>
        <VisaFactsRow fees={vf.fees} processingTime={vf.processingTime} />
        {vf.documents.length > 0 ? <ProgressBar value={validated} max={vf.documents.length} label={tDoc("validated")} tone={validated === vf.documents.length ? "success" : "primary"} /> : null}
        {vf.steps ? <div className="space-y-1 rounded-control border border-border bg-surface-subtle/50 p-4"><h3 className="text-sm font-semibold text-foreground">{t("steps")}</h3><p dir="auto" className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{vf.steps}</p></div> : null}
        {vf.documents.length > 0 ? (
          <ul className="divide-y divide-border border-t border-border">
            {vf.documents.map((d, di) => (
              <li key={`${d.nameEn}-${di}`} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <span className="font-medium text-foreground">{pickLocaleName(locale, d.nameFr, d.nameEn, d.nameAr)}</span>
                <Badge tone={visaDocTone(d.status)}>{tDoc(d.status)}</Badge>
              </li>
            ))}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function PortalVisaView({ visaFiles }: { visaFiles: VisaFiles }) {
  const t = useTranslations("portal.visa");
  return (
    <div className="space-y-6">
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
