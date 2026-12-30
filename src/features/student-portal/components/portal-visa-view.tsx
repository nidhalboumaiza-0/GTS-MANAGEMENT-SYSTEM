"use client";

import { AlertTriangle, CheckCircle2, Stamp } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { EmptyState } from "@/components/ui/empty-state";
import type { z } from "zod";
import type { portalVisaResponseSchema } from "../schemas";

type VisaFiles = z.infer<typeof portalVisaResponseSchema>["visaFiles"];

function pickLocaleName(locale: string, fr: string, en: string, ar: string) {
  return locale === "ar" ? ar : locale === "en" ? en : fr;
}

export function PortalVisaView({ visaFiles }: { visaFiles: VisaFiles }) {
  const t = useTranslations("portal.visa");
  const tDoc = useTranslations("portal.documents.status");
  const locale = useLocale();

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{t("title")}</h1>
        <p className="text-base text-muted-foreground">{t("subtitle")}</p>
      </div>
      {visaFiles.length === 0 ? (
        <EmptyState icon={<Stamp className="size-6" aria-hidden="true" />} title={t("emptyTitle")} description={t("emptyDescription")} />
      ) : (
        <div className="space-y-5">
          {visaFiles.map((vf, idx) => (
            <Card key={`${vf.countryCode}-${idx}`}>
              <CardHeader className="space-y-2">
                <CountryLabel code={vf.countryCode} name={pickLocaleName(locale, vf.countryNameFr, vf.countryNameEn, vf.countryNameAr)} size="sm" />
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-xl">{vf.visaName || t("defaultVisaTitle")}</CardTitle>
                  <Badge tone={vf.verified ? "success" : "warning"} className="gap-1">
                    {vf.verified ? <CheckCircle2 className="size-3.5" aria-hidden="true" /> : <AlertTriangle className="size-3.5" aria-hidden="true" />}
                    <span>{t(vf.verified ? "verified" : "confirmWithAgency")}</span>
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {vf.fees ? <div className="rounded-card border border-border bg-surface-subtle p-3"><p className="text-xs text-muted-foreground">{t("fees")}</p><p className="text-sm font-medium text-foreground">{vf.fees}</p></div> : null}
                  {vf.processingTime ? <div className="rounded-card border border-border bg-surface-subtle p-3"><p className="text-xs text-muted-foreground">{t("processingTime")}</p><p className="text-sm font-medium text-foreground">{vf.processingTime}</p></div> : null}
                </div>
                {vf.steps ? <div className="space-y-1"><h3 className="text-sm font-semibold text-foreground">{t("steps")}</h3><p className="whitespace-pre-wrap text-sm text-muted-foreground">{vf.steps}</p></div> : null}
                <ul className="divide-y divide-border border-t border-border">
                  {vf.documents.map((d, di) => (
                    <li key={`${d.nameEn}-${di}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                      <span className="font-medium text-foreground">{pickLocaleName(locale, d.nameFr, d.nameEn, d.nameAr)}</span>
                      <Badge tone={d.status === "validated" ? "success" : d.status === "rejected" ? "danger" : "neutral"}>{tDoc(d.status)}</Badge>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
