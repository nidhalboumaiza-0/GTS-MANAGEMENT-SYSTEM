"use client";

import { ArrowRight, CheckCircle2, Circle, CreditCard, FileWarning, MessageCircle, Sparkles } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { z } from "zod";
import type { portalHomeResponseSchema } from "../schemas";

type HomeData = z.infer<typeof portalHomeResponseSchema>;

function pickLocaleName(locale: string, fr: string, en: string, ar: string) {
  return locale === "ar" ? ar : locale === "en" ? en : fr;
}

function ProgressStepsCard({ progress }: { progress: HomeData["progress"] }) {
  const t = useTranslations("portal.home.steps");
  const steps = [
    { key: "dossier", done: progress.dossierDone },
    { key: "applications", done: progress.applicationsStarted },
    { key: "response", done: progress.responseReceived },
    { key: "visa", done: progress.visaStarted },
    { key: "departure", done: false },
  ] as const;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{t("title")}</CardTitle>
      </CardHeader>
      <CardContent>
        <ol className="grid grid-cols-1 gap-3 sm:grid-cols-5">
          {steps.map((step, idx) => (
            <li key={step.key} className={cn("flex items-center gap-2.5 rounded-card border p-3 sm:flex-col sm:text-center", step.done ? "border-success-border bg-success-bg text-success-fg" : "border-border bg-surface-subtle text-muted-foreground")}>
              {step.done ? <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" /> : <Circle className="size-5 shrink-0" aria-hidden="true" />}
              <span className="text-sm font-medium">{`${idx + 1}. ${t(step.key)}`}</span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

function TodoCard({ missingDocs }: { missingDocs: HomeData["missingDocs"] }) {
  const t = useTranslations("portal.home.todo");
  const locale = useLocale();
  if (missingDocs.length === 0) {
    return (
      <Card className="border-success-border bg-success-bg">
        <CardContent className="flex items-start gap-3 p-5 text-success-fg">
          <Sparkles className="mt-0.5 size-6 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="text-lg font-semibold">{t("allGoodTitle")}</h2>
            <p className="text-sm">{t("allGoodDescription")}</p>
          </div>
        </CardContent>
      </Card>
    );
  }
  return (
    <Card>
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <CardTitle className="text-lg">{t("title")}</CardTitle>
          <CardDescription>{t("subtitle", { count: missingDocs.length })}</CardDescription>
        </div>
        <Button asChild variant="outline" size="sm" className="min-h-touch sm:min-h-0">
          <Link href="/portal/documents">
            <span>{t("viewAll")}</span>
            <ArrowRight className="size-4 rtl:rotate-180" aria-hidden="true" />
          </Link>
        </Button>
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-border">
          {missingDocs.map((doc) => (
            <li key={`${doc.fileKind}-${doc.code}`} className="flex items-start gap-3 py-3">
              <FileWarning className={cn("mt-0.5 size-5 shrink-0", doc.status === "rejected" ? "text-danger-fg" : "text-warning-fg")} aria-hidden="true" />
              <div className="min-w-0 space-y-0.5">
                <p className="text-base font-medium text-foreground">{pickLocaleName(locale, doc.nameFr, doc.nameEn, doc.nameAr)}</p>
                <p className="text-sm text-muted-foreground">{t(doc.status === "rejected" ? "toCorrect" : "missing")}</p>
                {doc.rejectionReason ? <p className="text-sm text-danger-fg">{doc.rejectionReason}</p> : null}
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function PaymentsAndContactCards({
  allowPayments,
  agencyContactText,
}: {
  allowPayments: boolean;
  agencyContactText: string;
}) {
  const t = useTranslations("portal.home");
  if (!allowPayments && !agencyContactText) return null;
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {allowPayments ? (
        <Card className="transition-colors duration-fast hover:border-primary-border">
          <CardContent className="flex items-center justify-between gap-3 p-5">
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-primary-subtle text-primary" aria-hidden="true">
                <CreditCard className="size-5" />
              </span>
              <div className="min-w-0 space-y-0.5">
                <h2 className="text-base font-semibold text-foreground">{t("paymentsCardTitle")}</h2>
                <p className="text-sm text-muted-foreground">{t("paymentsCardDesc")}</p>
              </div>
            </div>
            <Button asChild variant="outline" size="sm" className="min-h-touch shrink-0 sm:min-h-0">
              <Link href="/portal/payments">
                <span>{t("paymentsCardOpen")}</span>
                <ArrowRight className="size-4 rtl:rotate-180" aria-hidden="true" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}
      {agencyContactText ? (
        <Card className="bg-surface-subtle">
          <CardContent className="flex items-start gap-3 p-5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-surface text-primary" aria-hidden="true">
              <MessageCircle className="size-5" />
            </span>
            <div className="min-w-0 space-y-1">
              <h2 className="text-base font-semibold text-foreground">{t("contactTitle")}</h2>
              <p dir="auto" className="text-sm text-muted-foreground">{agencyContactText}</p>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

export function PortalHomeView({ home, allowPayments = false }: { home: HomeData; allowPayments?: boolean }) {
  const t = useTranslations("portal.home");
  const locale = useLocale();
  const country = pickLocaleName(locale, home.countryNameFr, home.countryNameEn, home.countryNameAr);
  const level = pickLocaleName(locale, home.levelNameFr, home.levelNameEn, home.levelNameAr);

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{t("welcome", { name: home.firstName })}</h1>
        <div className="flex flex-wrap items-center gap-3 text-base text-muted-foreground">
          <CountryLabel code={home.countryCode} name={country} size="sm" />
          <span aria-hidden="true">•</span>
          <span>{level}</span>
        </div>
      </div>
      <ProgressStepsCard progress={home.progress} />
      <TodoCard missingDocs={home.missingDocs} />
      <PaymentsAndContactCards allowPayments={allowPayments} agencyContactText={home.agencyContactText} />
    </div>
  );
}
