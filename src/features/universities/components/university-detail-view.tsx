"use client";

import * as React from "react";
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  ExternalLink,
  GitCompare,
  GitMerge,
  Globe,
  GraduationCap,
  Mail,
  MinusCircle,
  Pencil,
  Phone,
} from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { CountryLabel } from "@/components/ui/country-flag";
import { useToast } from "@/components/ui/toast";
import {
  StartApplicationButton,
  type StartApplicationStudentOption,
  type UniversityAgencyHistory,
} from "@/features/applications";
import type { ScholarshipCatalogItem } from "@/features/visa-scholarships";
import { Link, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { setUniversityActiveAction } from "../admin-actions";
import type {
  UniversityContactItem,
  UniversityDetail,
  UniversityFieldOption,
  UniversityLevelOption,
  UniversityPickerOption,
} from "../types";
import { FavouriteButton, UniversityKindBadge } from "./university-badges";
import { UniversityContactsCard } from "./university-contacts-card";
import {
  AddProgramDialog,
  MergeUniversityDialog,
  ReportOutdatedDialog,
} from "./university-detail-dialogs";
import { UniversityDetailTabs } from "./university-detail-tabs";

function ReferenceVerificationBanner({ detail }: { detail: UniversityDetail }) {
  const t = useTranslations("universities.detail");
  const format = useFormatter();

  return (
    <div role="status" className="flex flex-col gap-2 rounded-card border border-warning-border bg-warning-bg p-3.5 text-xs text-warning-fg sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-0.5">
        <p className="font-semibold">{t("referenceWarningTitle")}</p>
        <p>
          {t("sourceMeta", {
            source: detail.source ?? t("manualSource"),
            date: detail.lastCheckedAt
              ? format.dateTime(new Date(detail.lastCheckedAt), { dateStyle: "medium", timeZone: "Africa/Tunis" })
              : t("notSpecified"),
          })}
        </p>
      </div>
      {detail.websiteUrl ? (
        <Button asChild variant="outline" size="sm" className="shrink-0 bg-surface text-foreground">
          <a href={detail.websiteUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
            <span>{t("confirmOfficialSite")}</span>
          </a>
        </Button>
      ) : null}
    </div>
  );
}

function UniversityIdentityCard({ detail }: { detail: UniversityDetail }) {
  const t = useTranslations("universities");
  return (
    <Card>
      <CardHeader><CardTitle>{t("detail.identityTitle")}</CardTitle></CardHeader>
      <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <dl className="space-y-2 text-sm">
          <div className="flex items-center gap-2"><Globe className="size-4 text-muted-foreground" aria-hidden="true" /><CountryLabel code={detail.countryCode} name={detail.countryName} size="sm" /><span>· {[detail.city, detail.region].filter(Boolean).join(", ") || "—"}</span></div>
          {detail.contactEmail ? <div className="flex items-center gap-2"><Mail className="size-4 text-muted-foreground" aria-hidden="true" /><span dir="ltr">{detail.contactEmail}</span></div> : null}
          {detail.phone ? <div className="flex items-center gap-2"><Phone className="size-4 text-muted-foreground" aria-hidden="true" /><span dir="ltr">{detail.phone}</span></div> : null}
          {detail.websiteUrl ? <div><a href={detail.websiteUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline" dir="ltr">{detail.websiteUrl}</a></div> : null}
          {detail.applicationUrl ? <div><a href={detail.applicationUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline" dir="ltr">{detail.applicationUrl}</a></div> : null}
        </dl>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {detail.levels.map((l) => <Badge key={l.id} tone="neutral">{l.name}</Badge>)}
            {detail.teachingLanguages.map((lang) => <Badge key={lang} tone="info">{t(`languages.${lang}`)}</Badge>)}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {detail.fields.map((f) => (
              <Link key={f.id} href={`/universities/fields/${f.code}`}>
                <Badge tone="neutral">{f.name}</Badge>
              </Link>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function DetailHeaderActions({
  detail, startStudents, onOpenReport, onOpenMerge, onOpenToggleActive,
}: {
  detail: UniversityDetail; startStudents: StartApplicationStudentOption[];
  onOpenReport: () => void; onOpenMerge: () => void; onOpenToggleActive: () => void;
}) {
  const t = useTranslations("universities");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <FavouriteButton universityId={detail.id} initialFavourite={detail.isFavourite} universityName={detail.name} />
      <Button asChild variant="outline" size="sm">
        <Link href={`/universities/compare?ids=${detail.id}`}><GitCompare className="size-4" aria-hidden="true" /><span>{t("actions.compare")}</span></Link>
      </Button>
      <Button asChild variant="outline" size="sm">
        <Link href={`/universities/${detail.id}/edit`}><Pencil className="size-4" aria-hidden="true" /><span>{t("actions.edit")}</span></Link>
      </Button>
      <Button type="button" variant="outline" size="sm" onClick={onOpenReport}>
        <AlertTriangle className="size-4" aria-hidden="true" /><span>{t("actions.reportOutdated")}</span>
      </Button>
      <StartApplicationButton universityId={detail.id} universityName={detail.name} students={startStudents} />
      {detail.isAdmin ? (
        <>
          <Button type="button" variant="outline" size="sm" onClick={onOpenMerge}><GitMerge className="size-4" aria-hidden="true" /><span>{t("actions.merge")}</span></Button>
          <Button type="button" variant="outline" size="sm" onClick={onOpenToggleActive}><Archive className="size-4" aria-hidden="true" /><span>{t(detail.isActive ? "actions.deactivate" : "actions.activate")}</span></Button>
        </>
      ) : null}
    </div>
  );
}

function UniversityDetailHeaderCard({
  detail, startStudents, pendingSuggestionsCount, onOpenReport, onOpenMerge, onOpenToggleActive,
}: {
  detail: UniversityDetail; startStudents: StartApplicationStudentOption[];
  pendingSuggestionsCount: number;
  onOpenReport: () => void; onOpenMerge: () => void; onOpenToggleActive: () => void;
}) {
  const t = useTranslations("universities");
  return (
    <Card>
      <CardContent className="flex flex-col gap-4 pt-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <UniversityKindBadge kind={detail.kind} />
            {!detail.isActive ? <Badge tone="warning"><MinusCircle className="size-3.5" aria-hidden="true" /><span>{t("statuses.inactive")}</span></Badge> : null}
            {detail.offersDoctorate ? <Badge tone="success"><GraduationCap className="size-3.5" aria-hidden="true" /><span>{t("badges.doctorate")}</span></Badge> : null}
            {pendingSuggestionsCount > 0 ? (
              <Link href="/catalog/updates">
                <Badge tone="warning">{t("catalogUpdates.pendingBadge", { count: pendingSuggestionsCount })}</Badge>
              </Link>
            ) : null}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{detail.name}</h1>
        </div>
        <DetailHeaderActions detail={detail} startStudents={startStudents} onOpenReport={onOpenReport} onOpenMerge={onOpenMerge} onOpenToggleActive={onOpenToggleActive} />
      </CardContent>
    </Card>
  );
}

function UniversityDialogsBundle({
  detail, dialog, allLevels, allFields, pickerOptions, pending, onOpenChange, onToggleActive,
}: {
  detail: UniversityDetail; dialog: "report" | "merge" | "program" | "active" | null;
  allLevels: UniversityLevelOption[]; allFields: UniversityFieldOption[]; pickerOptions: UniversityPickerOption[];
  pending: boolean; onOpenChange: (next: "report" | "merge" | "program" | "active" | null) => void; onToggleActive: () => void;
}) {
  const t = useTranslations("universities");
  return (
    <>
      <ReportOutdatedDialog open={dialog === "report"} universityId={detail.id} universityName={detail.name} onOpenChange={(o) => onOpenChange(o ? "report" : null)} />
      <AddProgramDialog open={dialog === "program"} universityId={detail.id} levels={allLevels} fields={allFields} onOpenChange={(o) => onOpenChange(o ? "program" : null)} />
      {detail.isAdmin ? (
        <>
          <MergeUniversityDialog open={dialog === "merge"} sourceId={detail.id} sourceName={detail.name} options={pickerOptions} onOpenChange={(o) => onOpenChange(o ? "merge" : null)} />
          <ConfirmDialog
            open={dialog === "active"}
            onOpenChange={(o) => onOpenChange(o ? "active" : null)}
            title={t(detail.isActive ? "dialogs.deactivate.title" : "dialogs.activate.title", { name: detail.name })}
            description={t(detail.isActive ? "dialogs.deactivate.description" : "dialogs.activate.description")}
            destructive={detail.isActive}
            pending={pending}
            onConfirm={onToggleActive}
          />
        </>
      ) : null}
    </>
  );
}

export function UniversityDetailView({
  detail, allLevels, allFields, pickerOptions, agencyHistory, startStudents, scholarships,
  contacts = [], pendingSuggestionsCount = 0, scholarshipPendingCounts,
}: {
  detail: UniversityDetail; allLevels: UniversityLevelOption[]; allFields: UniversityFieldOption[];
  pickerOptions: UniversityPickerOption[]; agencyHistory: UniversityAgencyHistory; startStudents: StartApplicationStudentOption[];
  scholarships: ScholarshipCatalogItem[];
  contacts?: UniversityContactItem[];
  pendingSuggestionsCount?: number;
  scholarshipPendingCounts?: Record<string, number>;
}) {
  const t = useTranslations("universities");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [dialog, setDialog] = React.useState<"report" | "merge" | "program" | "active" | null>(null);
  const [pending, setPending] = React.useState(false);

  async function handleToggleActive() {
    setPending(true);
    const res = await setUniversityActiveAction({ universityId: detail.id, isActive: !detail.isActive, locale });
    setPending(false);
    setDialog(null);
    if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    toast({ title: t(detail.isActive ? "toasts.deactivatedTitle" : "toasts.activatedTitle"), tone: "success" });
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <Button asChild variant="ghost" size="sm">
        <Link href={`/universities/country/${detail.countryCode}`}>
          <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
          <span>{t("actions.backToCountry", { country: detail.countryName })}</span>
        </Link>
      </Button>
      <UniversityDetailHeaderCard detail={detail} startStudents={startStudents} pendingSuggestionsCount={pendingSuggestionsCount} onOpenReport={() => setDialog("report")} onOpenMerge={() => setDialog("merge")} onOpenToggleActive={() => setDialog("active")} />
      <ReferenceVerificationBanner detail={detail} />
      <UniversityIdentityCard detail={detail} />
      <UniversityContactsCard universityId={detail.id} contacts={contacts} isAdmin={detail.isAdmin} />
      <UniversityDetailTabs detail={detail} allLevels={allLevels} agencyHistory={agencyHistory} scholarships={scholarships} scholarshipPendingCounts={scholarshipPendingCounts} onOpenAddProgram={() => setDialog("program")} />
      <UniversityDialogsBundle detail={detail} dialog={dialog} allLevels={allLevels} allFields={allFields} pickerOptions={pickerOptions} pending={pending} onOpenChange={setDialog} onToggleActive={() => void handleToggleActive()} />
    </div>
  );
}
