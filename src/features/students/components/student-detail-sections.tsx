"use client";

import {
  Archive,
  ArchiveRestore,
  BookUser,
  GraduationCap,
  Pencil,
  StickyNote,
  Trash2,
  UserCheck,
  UserPlus,
  UserRound,
} from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { FileStatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { DetailItem, DetailList } from "@/components/ui/detail-list";
import { PaneSection } from "@/components/ui/pane-section";
import { Link } from "@/i18n/navigation";
import { buildStudentsHref } from "../search-filters";
import type { StudentDetail } from "../types";
import { PassportExpiryBadge } from "./passport-expiry-badge";
import { StudentPhotoControl } from "./student-photo-picker";
import { StudentStudyPathBadge } from "./student-study-path-badge";

function DetailField({
  label,
  value,
  dir,
  href,
  wide,
}: {
  label: string;
  value: string | null | undefined;
  dir?: "ltr" | "rtl";
  href?: string;
  /** Takes the whole width, for values that are often long. */
  wide?: boolean;
}) {
  const t = useTranslations("students");
  const text = value?.trim();
  return (
    <DetailItem label={label} className={wide ? "col-span-2" : undefined}>
      {!text ? <span className="font-normal text-muted-foreground">{t("detail.emptyValue")}</span> : null}
      {text && href ? <Link href={href} className="wrap-anywhere text-primary hover:underline">{text}</Link> : null}
      {text && !href ? <bdi dir={dir} className={wide || dir === "ltr" ? "wrap-anywhere" : undefined}>{text}</bdi> : null}
    </DetailItem>
  );
}

function getRegistrationHref(registeredOn: string): string {
  const [year, month] = registeredOn.split("-").map((part) => Number.parseInt(part, 10));
  return year && month ? `/students/registrations?year=${year}&month=${month}` : "/students/registrations";
}

/** Everything known about the person and the file, in one panel. */
export function StudentInfoPanel({ detail }: { detail: StudentDetail }) {
  const t = useTranslations("students");
  const format = useFormatter();
  const formatDay = (day: string) => format.dateTime(new Date(`${day}T12:00:00Z`), { dateStyle: "medium" });

  return (
    <Card className="overflow-hidden">
      <PaneSection as="h3" icon={UserRound} title={t("detail.sections.identityAndContact")} className="border-t-0 sm:px-5">
        <DetailList className="grid-cols-2">
          <DetailField label={t("fields.firstName")} value={detail.firstName} />
          <DetailField label={t("fields.lastName")} value={detail.lastName} />
          <DetailField label={t("fields.nameAr")} value={detail.nameAr} dir="rtl" />
          <DetailField label={t("fields.phone")} value={detail.phone} dir="ltr" />
          <DetailField label={t("fields.email")} value={detail.email} dir="ltr" wide />
          <DetailField label={t("fields.applicationEmail")} value={detail.applicationEmail} dir="ltr" wide />
          <DetailField label={t("fields.address")} value={detail.address} wide />
        </DetailList>
      </PaneSection>
      <PaneSection as="h3" icon={BookUser} title={t("detail.sections.dossierAndPassport")} className="sm:px-5">
        <DetailList className="grid-cols-2">
          <DetailField label={t("fields.passportNumber")} value={detail.passportNumber} dir="ltr" />
          <DetailField label={t("fields.passportExpiry")} value={detail.passportExpiry ? formatDay(detail.passportExpiry) : null} />
          <DetailField label={t("fields.registeredOn")} value={formatDay(detail.registeredOn)} href={getRegistrationHref(detail.registeredOn)} />
          <DetailField label={t("fields.createdBy")} value={detail.createdByName} />
          <DetailField label={t("fields.desiredStudyField")} value={detail.desiredStudyFieldName} href={detail.desiredStudyFieldId ? buildStudentsHref({ fieldId: detail.desiredStudyFieldId }) : undefined} wide />
        </DetailList>
      </PaneSection>
      {detail.note ? (
        <PaneSection as="h3" icon={StickyNote} title={t("fields.note")} className="sm:px-5">
          <p dir="auto" className="whitespace-pre-wrap text-sm text-foreground">{detail.note}</p>
        </PaneSection>
      ) : null}
    </Card>
  );
}

function StudentHeaderActions({
  detail, onOpenReassign, onOpenArchive, onOpenDelete,
}: {
  detail: StudentDetail; onOpenReassign: () => void; onOpenArchive: () => void; onOpenDelete: () => void;
}) {
  const t = useTranslations("students");
  const isArchived = detail.status === "archived";
  if (!detail.canEdit && !detail.isAdmin) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3 2xl:shrink-0 2xl:border-t-0 2xl:pt-0">
      {detail.canEdit ? (
        <Button asChild variant="outline" size="sm">
          <Link href={`/students/${detail.id}/edit`}>
            <Pencil className="size-3.5" aria-hidden="true" />
            <span>{t("actions.edit")}</span>
          </Link>
        </Button>
      ) : null}
      {detail.isAdmin ? (
        <>
          <Button type="button" variant="outline" size="sm" onClick={onOpenReassign}><UserPlus className="size-3.5" aria-hidden="true" /><span>{t("actions.reassign")}</span></Button>
          <Button type="button" variant="outline" size="sm" onClick={onOpenArchive}>
            {isArchived ? <ArchiveRestore className="size-3.5" aria-hidden="true" /> : <Archive className="size-3.5" aria-hidden="true" />}
            <span>{t(isArchived ? "actions.unarchive" : "actions.archive")}</span>
          </Button>
          <Button type="button" variant="ghost" size="sm" className="text-danger-fg hover:bg-danger-bg hover:text-danger-fg sm:ms-auto 2xl:ms-1" onClick={onOpenDelete}><Trash2 className="size-3.5" aria-hidden="true" /><span>{t("actions.delete")}</span></Button>
        </>
      ) : null}
    </div>
  );
}

export function StudentHeaderCard({
  detail, onOpenReassign, onOpenArchive, onOpenDelete,
}: {
  detail: StudentDetail; onOpenReassign: () => void; onOpenArchive: () => void; onOpenDelete: () => void;
}) {
  const t = useTranslations("students");
  return (
    <Card className="flex flex-col gap-4 p-4 sm:p-5 2xl:flex-row 2xl:items-center 2xl:justify-between">
      <div className="flex min-w-0 items-start gap-4 sm:items-center">
        <StudentPhotoControl
          studentId={detail.id}
          studentName={detail.fullName}
          initialPhotoUrl={detail.photoUrl}
          canEdit={detail.canEdit}
          hasIdPhotoImage={detail.hasIdPhotoImage}
          actionsInMenu
        />
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">{detail.fullName}</h1>
            {detail.nameAr ? <bdi dir="rtl" className="text-lg text-muted-foreground">{detail.nameAr}</bdi> : null}
            <FileStatusBadge status={detail.status} />
            <Link href={buildStudentsHref({ studyPath: detail.studyPath })} className="inline-flex">
              <StudentStudyPathBadge studyPath={detail.studyPath} />
            </Link>
            <PassportExpiryBadge state={detail.passportExpiryState} />
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <Link href={buildStudentsHref({ countryCode: detail.countryCode })} className="inline-flex items-center hover:text-primary hover:underline">
              <CountryLabel code={detail.countryCode} name={detail.countryName} size="sm" />
            </Link>
            <Link href={buildStudentsHref({ levelCode: detail.levelCode })} className="inline-flex items-center gap-1.5 hover:text-primary hover:underline">
              <GraduationCap className="size-4 shrink-0" aria-hidden="true" /><span>{detail.levelName}</span>
            </Link>
            <Link href={buildStudentsHref({ assignedTo: detail.assignedToId })} aria-label={`${t("fields.assignedTo")}: ${detail.assignedToName}`} title={t("fields.assignedTo")} className="inline-flex items-center gap-1.5 hover:text-primary hover:underline">
              <UserCheck className="size-4 shrink-0" aria-hidden="true" /><span>{detail.assignedToName}</span>
            </Link>
          </div>
        </div>
      </div>
      <StudentHeaderActions detail={detail} onOpenReassign={onOpenReassign} onOpenArchive={onOpenArchive} onOpenDelete={onOpenDelete} />
    </Card>
  );
}
