"use client";

import * as React from "react";
import { AlertTriangle, ArrowLeft, Building2, CheckCircle2, ExternalLink, Flag, HelpCircle, Mail, MapPin, Pencil, Phone, Power, ShieldAlert } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { useToast } from "@/components/ui/toast";
import { StartApplicationButton, UniversityAgencyHistoryPanel, type StartApplicationStudentOption, type UniversityAgencyHistory } from "@/features/applications";
import {
  FavouriteButton, ReportOutdatedDialog, UniversityContactsCard, UniversityTranslationCard,
  type UniversityContactItem, type UniversityTranslationRecord,
} from "@/features/universities";
import { Link, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { setTrainingCentreActiveAction } from "../actions";
import { safeExternalHref } from "../helpers";
import type { TrainingCentreDetail } from "../types";
import { OwnershipBadge, TriStateBadge } from "./training-badges";
import { TrainingProgrammesCard } from "./training-programmes-card";

function VisaAlertBanner({ detail }: { detail: TrainingCentreDetail }) {
  const t = useTranslations("trainingCentres.warnings");
  if (detail.studentVisa === "yes" && detail.acceptsNonEu === "yes") return null;
  if (detail.studentVisa === "no") {
    return (
      <div role="alert" className="flex items-start gap-3 rounded-card border border-danger-border bg-danger-bg p-4 text-sm text-danger-fg">
        <ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <div className="space-y-0.5"><p className="font-semibold">{t("visaNoBannerTitle")}</p><p className="text-xs">{t("visaNoBannerBody")}</p></div>
      </div>
    );
  }
  return (
    <div role="status" className="flex items-start gap-3 rounded-card border border-warning-border bg-warning-bg p-4 text-sm text-warning-fg">
      <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" /><p className="font-medium">{t("unconfirmedNotice")}</p>
    </div>
  );
}

function DetailField({ label, value }: { label: string; value: string | null | undefined }) {
  return <div className="min-w-0 space-y-0.5"><dt className="text-xs font-medium text-muted-foreground">{label}</dt><dd className="break-words whitespace-pre-wrap text-sm text-foreground">{value || "—"}</dd></div>;
}

function DetailHeader({ detail, busy, startAppStudents, onReport, onToggleActive }: { detail: TrainingCentreDetail; busy: boolean; startAppStudents: StartApplicationStudentOption[]; onReport: () => void; onToggleActive: () => void }) {
  const t = useTranslations("trainingCentres");
  const safeSite = safeExternalHref(detail.websiteUrl);
  const location = [detail.city, detail.region].filter(Boolean).join(", ");
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <OwnershipBadge ownership={detail.ownership} />
          {detail.stateRecognised === true ? <Badge tone="success"><CheckCircle2 className="size-3.5" aria-hidden="true" /><span>{t("badges.stateRecognised")}</span></Badge> : null}
          <Badge tone="info">{t("badges.englishSource")}</Badge>
          {!detail.isActive ? <Badge tone="warning">{t("badges.inactive")}</Badge> : null}
        </div>
        <h1 dir="auto" className="break-words text-2xl font-semibold tracking-tight text-foreground">{detail.name}</h1>
        {detail.nameEn && detail.nameEn !== detail.name ? <p dir="auto" className="break-words text-sm text-muted-foreground">{detail.nameEn}</p> : null}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <CountryLabel code={detail.countryCode} name={detail.countryName} size="sm" />
          {location ? <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" aria-hidden="true" /><span>{location}</span></span> : null}
          {detail.contactEmail ? <span className="inline-flex items-center gap-1" dir="ltr"><Mail className="size-3.5" aria-hidden="true" /><span>{detail.contactEmail}</span></span> : null}
          {detail.phone ? <span className="inline-flex items-center gap-1" dir="ltr"><Phone className="size-3.5" aria-hidden="true" /><span>{detail.phone}</span></span> : null}
        </div>
        {detail.recognition ? <p className="text-xs text-muted-foreground">{detail.recognition}</p> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <StartApplicationButton universityId={detail.id} universityName={detail.name} students={startAppStudents} />
        {safeSite ? <Button asChild variant="outline" size="sm"><a href={safeSite} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4 rtl:-scale-x-100" aria-hidden="true" /><span>{t("actions.website")}</span></a></Button> : null}
        <FavouriteButton universityId={detail.id} initialFavourite={detail.isFavourite} universityName={detail.name} />
        <Button type="button" variant="outline" size="sm" onClick={onReport}><Flag className="size-4" aria-hidden="true" /><span>{t("actions.report")}</span></Button>
        <Button asChild variant="outline" size="sm"><Link href={`/training-centres/${detail.id}/edit`}><Pencil className="size-4" aria-hidden="true" /><span>{t("actions.edit")}</span></Link></Button>
        {detail.isAdmin ? <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onToggleActive}><Power className="size-4" aria-hidden="true" /><span>{t(detail.isActive ? "actions.deactivate" : "actions.activate")}</span></Button> : null}
      </div>
    </div>
  );
}

function SourcesCard({ detail }: { detail: TrainingCentreDetail }) {
  const t = useTranslations("trainingCentres.detail");
  const format = useFormatter();
  const safeUrls = detail.sourceUrls.map((u) => safeExternalHref(u)).filter((x): x is string => x !== null);
  const rawDate = detail.lastCheckedOn ? `${detail.lastCheckedOn}T12:00:00Z` : detail.lastCheckedAt;
  const checkedDate = rawDate ? format.dateTime(new Date(rawDate), { dateStyle: "medium", timeZone: "Africa/Tunis" }) : null;
  return (
    <Card className="min-w-0 overflow-hidden">
      <CardHeader className="pb-3"><CardTitle className="text-base">{t("sourcesHeading")}</CardTitle></CardHeader>
      <CardContent className="min-w-0 space-y-3 text-sm">
        <p className="rounded-control border border-warning-border bg-warning-bg px-3 py-2 text-xs text-warning-fg">{t("verifyNotice")}</p>
        {checkedDate ? <p className="text-xs text-muted-foreground">{t("checkedOn", { date: checkedDate })}</p> : null}
        {safeUrls.length > 0 ? (
          <ul className="min-w-0 space-y-1.5">
            {safeUrls.map((url) => <li key={url} className="min-w-0"><a href={url} target="_blank" rel="noopener noreferrer" className="flex w-full min-w-0 items-center gap-1.5 text-xs text-primary hover:underline"><ExternalLink className="size-3.5 shrink-0 rtl:-scale-x-100" aria-hidden="true" /><span className="min-w-0 flex-1 truncate" dir="ltr">{url}</span></a></li>)}
          </ul>
        ) : <p className="text-xs text-muted-foreground">{t("noSources")}</p>}
      </CardContent>
    </Card>
  );
}

function VisaAndAdmissionGrid({ detail }: { detail: TrainingCentreDetail }) {
  const t = useTranslations("trainingCentres");
  const triBool = (val: boolean | null) => val === true ? t("detail.yes") : val === false ? t("detail.no") : t("detail.notSpecified");
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">{t("detail.visaHeading")}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2"><TriStateBadge kind="visa" value={detail.studentVisa} /><TriStateBadge kind="nonEu" value={detail.acceptsNonEu} /></div>
          {detail.studentVisa === "unclear" || detail.acceptsNonEu === "unclear" ? <p className="flex items-center gap-1.5 text-xs text-warning-fg"><HelpCircle className="size-3.5 shrink-0" aria-hidden="true" /><span>{t("warnings.unconfirmedNotice")}</span></p> : null}
          <dl className="space-y-2.5"><DetailField label={t("detail.visaType")} value={detail.visaType} /><DetailField label={t("detail.visaNotes")} value={detail.visaNotes} /></dl>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">{t("detail.admissionHeading")}</CardTitle></CardHeader>
        <CardContent>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <DetailField label={t("detail.minimumDiploma")} value={detail.minimumDiploma} /><DetailField label={t("detail.languageLevel")} value={detail.languageLevel} />
            <DetailField label={t("detail.ageRequirement")} value={detail.ageRequirement} /><DetailField label={t("detail.entranceSelection")} value={detail.entranceSelection} />
            <DetailField label={t("detail.accommodationHelp")} value={triBool(detail.accommodationHelp)} /><DetailField label={t("detail.stateRecognised")} value={triBool(detail.stateRecognised)} />
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}

export function TrainingDetailView({ detail, contacts, translations, agencyHistory, startAppStudents = [] }: {
  detail: TrainingCentreDetail; contacts: UniversityContactItem[];
  translations: UniversityTranslationRecord[]; agencyHistory: UniversityAgencyHistory;
  startAppStudents?: StartApplicationStudentOption[];
}) {
  const t = useTranslations("trainingCentres");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [reportOpen, setReportOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  async function toggleActive() {
    setBusy(true);
    const res = await setTrainingCentreActiveAction({ id: detail.id, isActive: !detail.isActive, locale });
    setBusy(false);
    if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    toast({ title: t(detail.isActive ? "toasts.deactivated" : "toasts.activated"), tone: "success" });
    router.refresh();
  }

  return (
    <div className="min-w-0 space-y-6">
      <div className="space-y-3">
        <Link href={`/training-centres/country/${detail.countryCode}`} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" /><span>{t("actions.backToCountry", { country: detail.countryName })}</span>
        </Link>
        <VisaAlertBanner detail={detail} />
        <DetailHeader detail={detail} busy={busy} startAppStudents={startAppStudents} onReport={() => setReportOpen(true)} onToggleActive={() => void toggleActive()} />
        {detail.relatedUniversity ? (
          <Link href={`/universities/${detail.relatedUniversity.id}`} className="inline-flex items-center gap-1.5 rounded-control border border-primary-border bg-primary-subtle px-3 py-1.5 text-xs font-medium text-primary hover:underline">
            <Building2 className="size-3.5" aria-hidden="true" /><span>{t("detail.relatedUniversity", { name: detail.relatedUniversity.name })}</span>
          </Link>
        ) : null}
      </div>
      <VisaAndAdmissionGrid detail={detail} />
      <TrainingProgrammesCard programmes={detail.programmes} />
      <UniversityTranslationCard universityId={detail.id} initialTranslations={translations} original={{ howToApply: detail.visaNotes, languageRequirement: detail.languageLevel, requiredDocuments: detail.minimumDiploma ? [detail.minimumDiploma] : [] }} />
      {detail.notes ? <Card className="min-w-0"><CardHeader className="pb-2"><CardTitle className="text-base">{t("detail.notesHeading")}</CardTitle></CardHeader><CardContent><p className="break-words whitespace-pre-wrap text-sm text-foreground">{detail.notes}</p></CardContent></Card> : null}
      <SourcesCard detail={detail} />
      <UniversityContactsCard universityId={detail.id} contacts={contacts} isAdmin={detail.isAdmin} />
      <Card><CardHeader className="pb-3"><CardTitle className="text-base">{t("detail.agencyHistoryHeading")}</CardTitle></CardHeader><CardContent><UniversityAgencyHistoryPanel history={agencyHistory} /></CardContent></Card>
      <ReportOutdatedDialog open={reportOpen} universityId={detail.id} universityName={detail.name} onOpenChange={setReportOpen} />
    </div>
  );
}
