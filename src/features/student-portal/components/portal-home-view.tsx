"use client";

import { AlertCircle, ArrowRight, Briefcase, CheckCircle2, Circle, Clock, CreditCard, FileText, FileWarning, MessageCircle, Sparkles, Stamp } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { StudentAvatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { ProgressBar } from "@/components/ui/progress-bar";
import { TONE_FILL } from "@/components/ui/tone";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { z } from "zod";
import { dedupeMissingDocs, type MergedMissingDoc } from "../dedupe-documents";
import type { portalHomeResponseSchema } from "../schemas";

type HomeData = z.infer<typeof portalHomeResponseSchema>;

function pickLocaleName(locale: string, fr: string, en: string, ar: string) {
  return locale === "ar" ? ar : locale === "en" ? en : fr;
}

function HeroWelcomeCard({ home, uniqueMissing }: { home: HomeData; uniqueMissing: MergedMissingDoc[] }) {
  const t = useTranslations("portal.home");
  const tProf = useTranslations("portal.profile");
  const locale = useLocale();
  const country = pickLocaleName(locale, home.countryNameFr, home.countryNameEn, home.countryNameAr);
  const level = pickLocaleName(locale, home.levelNameFr, home.levelNameEn, home.levelNameAr);
  const stepsDone = [home.progress.dossierDone, home.progress.applicationsStarted, home.progress.responseReceived, home.progress.visaStarted, false].filter(Boolean).length;
  const rejectedCount = uniqueMissing.filter((d) => d.status === "rejected").length;
  const pillTone = rejectedCount > 0 ? "danger" : uniqueMissing.length > 0 ? "warning" : "success";
  const pillLabel = rejectedCount > 0 ? t("heroActionRejected", { count: rejectedCount }) : uniqueMissing.length > 0 ? t("heroActionMissing", { count: uniqueMissing.length }) : t("heroActionDone");

  return (
    <Card className="overflow-hidden border-primary-border/60 bg-surface">
      <div className="bg-primary-subtle/50 px-4 py-4 sm:px-6 sm:py-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3.5">
            <StudentAvatar name={home.firstName} size="lg" className="border-primary-border" />
            <div className="min-w-0 space-y-1.5">
              <h1 className="truncate text-xl font-bold tracking-tight text-foreground sm:text-3xl">{t("welcome", { name: home.firstName })}</h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground sm:text-sm">
                <CountryLabel code={home.countryCode} name={country} size="sm" />
                <span aria-hidden="true">•</span>
                <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-foreground">{level}</span>
                <span className="rounded-full border border-primary-border bg-surface px-2.5 py-0.5 text-xs font-medium text-primary">{tProf(`studyPathValues.${home.studyPath}`)}</span>
                <Link href="/portal/documents" className="inline-flex min-h-9 items-center rounded-badge focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-0">
                  <Badge tone={pillTone} className="transition-opacity hover:opacity-85">
                    {rejectedCount > 0 ? <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" /> : uniqueMissing.length > 0 ? <Clock className="size-3.5 shrink-0" aria-hidden="true" /> : <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />}
                    <span>{pillLabel}</span>
                  </Badge>
                </Link>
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

function QuickLinksStrip({ home, uniqueMissing }: { home: HomeData; uniqueMissing: MergedMissingDoc[] }) {
  const tNav = useTranslations("portal.nav");
  const tHome = useTranslations("portal.home");
  const rejectedCount = uniqueMissing.filter((d) => d.status === "rejected").length;
  const docTone = rejectedCount > 0 ? "danger" : uniqueMissing.length > 0 ? "warning" : "success";
  const items = [
    { href: "/portal/documents", icon: FileText, label: tNav("short.documents"), fullLabel: tNav("documents"), value: uniqueMissing.length === 0 ? tHome("quick.done") : String(uniqueMissing.length), sub: rejectedCount > 0 ? tHome("quick.rejectedShort", { count: rejectedCount }) : uniqueMissing.length === 0 ? tHome("quick.allReady") : tHome("quick.remaining"), tone: docTone as "danger" | "warning" | "success" },
    { href: "/portal/applications", icon: Briefcase, label: tNav("short.applications"), fullLabel: tNav("applications"), value: home.progress.applicationsStarted ? tHome("quick.active") : tHome("quick.pending"), sub: tHome("quick.openApplications"), tone: (home.progress.applicationsStarted ? "success" : "neutral") as "success" | "neutral" },
    { href: "/portal/visa", icon: Stamp, label: tNav("short.visa"), fullLabel: tNav("visa"), value: home.progress.visaStarted ? tHome("quick.opened") : tHome("quick.pending"), sub: tHome("quick.openVisa"), tone: (home.progress.visaStarted ? "success" : "neutral") as "success" | "neutral" },
  ];

  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-3">
      {items.map(({ href, icon: Icon, label, fullLabel, value, sub, tone }) => (
        <Link key={href} href={href} className="block rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Card className="h-full transition-colors duration-fast hover:border-primary-border">
            <CardContent className="flex flex-col items-center gap-1.5 p-3 text-center sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:p-4 sm:text-start">
              <div className="min-w-0 space-y-0.5 sm:order-1">
                <p className="text-xs font-medium text-muted-foreground sm:hidden">{label}</p>
                <p className="hidden text-xs font-medium text-muted-foreground sm:block">{fullLabel}</p>
                <p className="truncate text-sm font-bold tabular-nums text-foreground sm:text-lg">{value}</p>
                <p className="hidden truncate text-xs text-muted-foreground sm:block">{sub}</p>
              </div>
              <span className={cn("order-first flex size-9 shrink-0 items-center justify-center rounded-control border sm:order-2 sm:size-10", tone === "neutral" ? "border-border bg-surface-subtle text-muted-foreground" : TONE_FILL[tone])} aria-hidden="true">
                <Icon className="size-4 sm:size-5" />
              </span>
            </CardContent>
          </Card>
        </Link>
      ))}
    </div>
  );
}

function ProgressStepsCard({ progress }: { progress: HomeData["progress"] }) {
  const t = useTranslations("portal.home.steps");
  const rawSteps = [
    { key: "dossier", done: progress.dossierDone },
    { key: "applications", done: progress.applicationsStarted },
    { key: "response", done: progress.responseReceived },
    { key: "visa", done: progress.visaStarted },
    { key: "departure", done: false },
  ] as const;
  const lastDoneIdx = rawSteps.reduce((acc, s, i) => (s.done ? i : acc), -1);

  return (
    <Card>
      <CardHeader className="pb-3"><CardTitle className="text-base">{t("title")}</CardTitle></CardHeader>
      <CardContent>
        <ol className="grid grid-cols-1 gap-2 sm:grid-cols-5 sm:gap-2.5">
          {rawSteps.map((step, idx) => {
            const inProgress = !step.done && idx < lastDoneIdx;
            return (
              <li key={step.key} className={cn("flex items-center justify-between gap-2.5 rounded-card border px-3 py-2.5 sm:flex-col sm:justify-center sm:py-3 sm:text-center", step.done ? "border-success-border bg-success-bg text-success-fg" : inProgress ? "border-primary-border bg-primary-subtle text-primary" : "border-border bg-surface-subtle text-muted-foreground")}>
                <div className="flex items-center gap-2 sm:flex-col sm:gap-1.5">
                  {step.done ? <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" /> : inProgress ? <Clock className="size-5 shrink-0" aria-hidden="true" /> : <Circle className="size-5 shrink-0" aria-hidden="true" />}
                  <span className="text-xs font-semibold sm:text-sm">{`${idx + 1}. ${t(step.key)}`}</span>
                </div>
                {inProgress ? <span className="text-xs font-medium">{t("inProgress")}</span> : null}
              </li>
            );
          })}
        </ol>
      </CardContent>
    </Card>
  );
}

function TodoDocRow({ doc }: { doc: MergedMissingDoc }) {
  const t = useTranslations("portal.home.todo");
  const tKind = useTranslations("portal.documents.fileKinds");
  const locale = useLocale();
  const rejected = doc.status === "rejected";
  return (
    <li className="flex flex-col gap-2 px-4 py-3.5 sm:px-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <FileWarning className={cn("mt-0.5 size-4 shrink-0", rejected ? "text-danger-fg" : "text-warning-fg")} aria-hidden="true" />
          <div className="min-w-0 space-y-0.5">
            <p className="text-sm font-medium text-foreground">{pickLocaleName(locale, doc.nameFr, doc.nameEn, doc.nameAr)}</p>
            <p className="text-xs text-muted-foreground">{t(rejected ? "toCorrect" : "missing")}</p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
          {doc.fileKinds.map((k) => <Badge key={k} tone="neutral">{tKind(k)}</Badge>)}
          <Badge tone={rejected ? "danger" : "warning"}>{t(rejected ? "badgeRejected" : "badgeMissing")}</Badge>
        </div>
      </div>
      {doc.rejectionReason ? (
        <p className="ms-6 flex items-start gap-2 rounded-control border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger-fg">
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span dir="auto">{doc.rejectionReason}</span>
        </p>
      ) : null}
    </li>
  );
}

function TodoCard({ uniqueMissing }: { uniqueMissing: MergedMissingDoc[] }) {
  const t = useTranslations("portal.home.todo");
  if (uniqueMissing.length === 0) {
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
        <div className="space-y-0.5"><CardTitle className="text-base">{t("title")}</CardTitle><CardDescription>{t("subtitle", { count: uniqueMissing.length })}</CardDescription></div>
        <Button asChild variant="outline" size="sm" className="min-h-touch sm:min-h-control-sm">
          <Link href="/portal/documents"><span>{t("viewAll")}</span><ArrowRight className="size-4 rtl:rotate-180" aria-hidden="true" /></Link>
        </Button>
      </CardHeader>
      <CardContent className="p-0">
        <ul className="divide-y divide-border">
          {uniqueMissing.slice(0, 6).map((doc, idx) => <TodoDocRow key={`${doc.code}-${idx}`} doc={doc} />)}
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
  const uniqueMissing = dedupeMissingDocs(home.missingDocs);
  return (
    <div className="space-y-4 sm:space-y-5">
      <HeroWelcomeCard home={home} uniqueMissing={uniqueMissing} />
      <QuickLinksStrip home={home} uniqueMissing={uniqueMissing} />
      <ProgressStepsCard progress={home.progress} />
      <TodoCard uniqueMissing={uniqueMissing} />
      <PaymentsAndContactCards allowPayments={allowPayments} agencyContactText={home.agencyContactText} />
    </div>
  );
}
