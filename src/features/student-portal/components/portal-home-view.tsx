"use client";

import { ArrowRight, Briefcase, CheckCircle2, Circle, CreditCard, FileText, FileWarning, MessageCircle, Sparkles, Stamp } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { StudentAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { z } from "zod";
import type { portalHomeResponseSchema } from "../schemas";

type HomeData = z.infer<typeof portalHomeResponseSchema>;

function pickLocaleName(locale: string, fr: string, en: string, ar: string) {
  return locale === "ar" ? ar : locale === "en" ? en : fr;
}

function HeroWelcomeCard({ home }: { home: HomeData }) {
  const t = useTranslations("portal.home");
  const locale = useLocale();
  const country = pickLocaleName(locale, home.countryNameFr, home.countryNameEn, home.countryNameAr);
  const level = pickLocaleName(locale, home.levelNameFr, home.levelNameEn, home.levelNameAr);
  const stepsDone = [home.progress.dossierDone, home.progress.applicationsStarted, home.progress.responseReceived, home.progress.visaStarted, false].filter(Boolean).length;

  return (
    <Card className="overflow-hidden border-primary-border/60 bg-surface">
      <div className="bg-primary-subtle/50 px-5 py-5 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3.5">
            <StudentAvatar name={home.firstName} size="lg" className="border-primary-border" />
            <div className="min-w-0 space-y-1.5">
              <h1 className="truncate text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{t("welcome", { name: home.firstName })}</h1>
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <CountryLabel code={home.countryCode} name={country} size="sm" />
                <span aria-hidden="true">•</span>
                <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-foreground">{level}</span>
              </div>
            </div>
          </div>
          <div className="w-full sm:w-52">
            <ProgressBar value={stepsDone} max={5} label={t("steps.title")} tone={stepsDone >= 4 ? "success" : "primary"} />
          </div>
        </div>
      </div>
    </Card>
  );
}

function QuickLinksStrip({ home }: { home: HomeData }) {
  const tNav = useTranslations("portal.nav");
  const tTodo = useTranslations("portal.home.todo");
  const items = [
    { href: "/portal/documents", icon: FileText, label: tNav("documents"), value: home.missingDocs.length === 0 ? "OK" : String(home.missingDocs.length), sub: home.missingDocs.length === 0 ? tTodo("allGoodTitle") : tTodo("subtitle", { count: home.missingDocs.length }) },
    { href: "/portal/applications", icon: Briefcase, label: tNav("applications"), value: home.progress.applicationsStarted ? "✓" : "—", sub: tNav("short.applications") },
    { href: "/portal/visa", icon: Stamp, label: tNav("visa"), value: home.progress.visaStarted ? "✓" : "—", sub: tNav("short.visa") },
  ];
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {items.map(({ href, icon: Icon, label, value, sub }) => (
        <Link key={href} href={href} className="block rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Card className="h-full transition-colors duration-fast hover:border-primary-border">
            <CardContent className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs font-medium text-muted-foreground">{label}</p>
                <p className="text-xl font-bold tabular-nums text-foreground">{value}</p>
                <p className="truncate text-xs text-muted-foreground">{sub}</p>
              </div>
              <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-primary-subtle text-primary" aria-hidden="true"><Icon className="size-5" /></span>
            </CardContent>
          </Card>
        </Link>
      ))}
    </div>
  );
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
      <CardHeader className="pb-3"><CardTitle className="text-base">{t("title")}</CardTitle></CardHeader>
      <CardContent>
        <ol className="grid grid-cols-1 gap-2.5 sm:grid-cols-5">
          {steps.map((step, idx) => (
            <li key={step.key} className={cn("flex items-center gap-2.5 rounded-card border px-3 py-3 sm:flex-col sm:text-center", step.done ? "border-success-border bg-success-bg text-success-fg" : "border-border bg-surface-subtle text-muted-foreground")}>
              {step.done ? <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" /> : <Circle className="size-5 shrink-0" aria-hidden="true" />}
              <span className="text-xs font-semibold sm:text-sm">{`${idx + 1}. ${t(step.key)}`}</span>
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
          <div className="space-y-1"><h2 className="text-base font-semibold">{t("allGoodTitle")}</h2><p className="text-sm">{t("allGoodDescription")}</p></div>
        </CardContent>
      </Card>
    );
  }
  return (
    <Card>
      <CardHeader className="flex flex-col gap-2 border-b border-border/70 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5"><CardTitle className="text-base">{t("title")}</CardTitle><CardDescription>{t("subtitle", { count: missingDocs.length })}</CardDescription></div>
        <Button asChild variant="outline" size="sm" className="min-h-touch sm:min-h-control-sm">
          <Link href="/portal/documents"><span>{t("viewAll")}</span><ArrowRight className="size-4 rtl:rotate-180" aria-hidden="true" /></Link>
        </Button>
      </CardHeader>
      <CardContent className="p-0">
        <ul className="divide-y divide-border">
          {missingDocs.slice(0, 6).map((doc) => (
            <li key={`${doc.fileKind}-${doc.code}`} className="flex items-start gap-3 px-5 py-3.5">
              <FileWarning className={cn("mt-0.5 size-4 shrink-0", doc.status === "rejected" ? "text-danger-fg" : "text-warning-fg")} aria-hidden="true" />
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-medium text-foreground">{pickLocaleName(locale, doc.nameFr, doc.nameEn, doc.nameAr)}</p>
                <p className="text-xs text-muted-foreground">{t(doc.status === "rejected" ? "toCorrect" : "missing")}</p>
                {doc.rejectionReason ? <p className="rounded-control border border-danger-border bg-danger-bg px-2.5 py-1.5 text-xs text-danger-fg">{doc.rejectionReason}</p> : null}
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function PaymentsAndContactCards({ allowPayments, agencyContactText }: { allowPayments: boolean; agencyContactText: string }) {
  const t = useTranslations("portal.home");
  if (!allowPayments && !agencyContactText) return null;
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {allowPayments ? (
        <Card className="transition-colors duration-fast hover:border-primary-border">
          <CardContent className="flex items-center justify-between gap-3 p-5">
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-primary-subtle text-primary" aria-hidden="true"><CreditCard className="size-5" /></span>
              <div className="min-w-0 space-y-0.5"><h2 className="text-base font-semibold text-foreground">{t("paymentsCardTitle")}</h2><p className="text-sm text-muted-foreground">{t("paymentsCardDesc")}</p></div>
            </div>
            <Button asChild variant="outline" size="sm" className="min-h-touch shrink-0 sm:min-h-control-sm">
              <Link href="/portal/payments"><span>{t("paymentsCardOpen")}</span><ArrowRight className="size-4 rtl:rotate-180" aria-hidden="true" /></Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}
      {agencyContactText ? (
        <Card className="bg-surface-subtle">
          <CardContent className="flex items-start gap-3 p-5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-surface text-primary" aria-hidden="true"><MessageCircle className="size-5" /></span>
            <div className="min-w-0 space-y-1"><h2 className="text-base font-semibold text-foreground">{t("contactTitle")}</h2><p dir="auto" className="text-sm text-muted-foreground">{agencyContactText}</p></div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

export function PortalHomeView({ home, allowPayments = false }: { home: HomeData; allowPayments?: boolean }) {
  return (
    <div className="space-y-5">
      <HeroWelcomeCard home={home} />
      <QuickLinksStrip home={home} />
      <ProgressStepsCard progress={home.progress} />
      <TodoCard missingDocs={home.missingDocs} />
      <PaymentsAndContactCards allowPayments={allowPayments} agencyContactText={home.agencyContactText} />
    </div>
  );
}
