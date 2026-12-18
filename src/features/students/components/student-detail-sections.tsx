"use client";

import {
  Archive,
  ArchiveRestore,
  Pencil,
  Trash2,
  UserPlus,
} from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { FileStatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { Link } from "@/i18n/navigation";
import { buildStudentsHref } from "../search-filters";
import type { StudentDetail } from "../types";
import { PassportExpiryBadge } from "./passport-expiry-badge";
import { StudentPhotoControl } from "./student-photo-picker";

function DetailField({
  label,
  value,
  dir,
  href,
}: {
  label: string;
  value: string | null | undefined;
  dir?: "ltr" | "rtl";
  href?: string;
}) {
  const t = useTranslations("students");
  const hasValue = Boolean(value && value.trim().length > 0);
  return (
    <div className="space-y-0.5">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd dir={dir} className="break-words text-sm text-foreground">
        {hasValue ? (
          href ? (
            <Link href={href} className="text-primary hover:underline">
              {value}
            </Link>
          ) : (
            value
          )
        ) : (
          <span className="text-muted-foreground">{t("detail.emptyValue")}</span>
        )}
      </dd>
    </div>
  );
}

export function StudentInfoGrid({ detail }: { detail: StudentDetail }) {
  const t = useTranslations("students");
  const format = useFormatter();
  const isArchived = detail.status === "archived";

  const regParts = detail.registeredOn.split("-");
  const regHref = regParts.length >= 2
    ? `/students/registrations?year=${Number.parseInt(regParts[0] ?? "", 10)}&month=${Number.parseInt(regParts[1] ?? "", 10)}`
    : "/students/registrations";

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>{t("detail.sections.identityAndContact")}</CardTitle></CardHeader>
        <CardContent>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <DetailField label={t("fields.firstName")} value={detail.firstName} />
            <DetailField label={t("fields.lastName")} value={detail.lastName} />
            <DetailField label={t("fields.nameAr")} value={detail.nameAr} dir="rtl" />
            <DetailField label={t("fields.phone")} value={detail.phone} dir="ltr" />
            <DetailField label={t("fields.email")} value={detail.email} dir="ltr" />
            <DetailField label={t("fields.applicationEmail")} value={detail.applicationEmail} dir="ltr" />
            <DetailField label={t("fields.address")} value={detail.address} />
          </dl>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>{t("detail.sections.dossierAndPassport")}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <DetailField label={t("fields.passportNumber")} value={detail.passportNumber} dir="ltr" />
            <DetailField label={t("fields.passportExpiry")} value={detail.passportExpiry ? format.dateTime(new Date(`${detail.passportExpiry}T12:00:00Z`), { dateStyle: "medium" }) : null} />
            <DetailField label={t("fields.registeredOn")} value={format.dateTime(new Date(`${detail.registeredOn}T12:00:00Z`), { dateStyle: "medium" })} href={regHref} />
            <DetailField label={t("fields.assignedTo")} value={detail.assignedToName} href={buildStudentsHref({ assignedTo: detail.assignedToId })} />
            <DetailField label={t("fields.desiredStudyField")} value={detail.desiredStudyFieldName} href={detail.desiredStudyFieldId ? buildStudentsHref({ fieldId: detail.desiredStudyFieldId }) : undefined} />
            <DetailField label={t("fields.createdBy")} value={detail.createdByName} />
            <DetailField label={t("fields.status")} value={isArchived ? t("detail.archivedState") : undefined} />
          </dl>
          {detail.note ? (
            <div className="rounded-control border border-border bg-muted/40 p-3 text-sm">
              <p className="mb-1 text-xs font-medium text-muted-foreground">{t("fields.note")}</p>
              <p className="whitespace-pre-wrap text-foreground">{detail.note}</p>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

function StudentHeaderActions({
  detail, onOpenReassign, onOpenArchive, onOpenDelete,
}: {
  detail: StudentDetail; onOpenReassign: () => void; onOpenArchive: () => void; onOpenDelete: () => void;
}) {
  const t = useTranslations("students");
  const isArchived = detail.status === "archived";
  return (
    <div className="flex flex-wrap items-center gap-2">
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
          <Button type="button" variant="destructive" size="sm" onClick={onOpenDelete}><Trash2 className="size-3.5" aria-hidden="true" /><span>{t("actions.delete")}</span></Button>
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
  return (
    <Card>
      <CardContent className="flex flex-col gap-4 pt-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-4">
            <StudentPhotoControl
              studentId={detail.id}
              studentName={detail.fullName}
              initialPhotoUrl={detail.photoUrl}
              canEdit={detail.canEdit}
              hasIdPhotoImage={detail.hasIdPhotoImage}
            />
          </div>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">{detail.fullName}</h1>
              <FileStatusBadge status={detail.status} />
              <PassportExpiryBadge state={detail.passportExpiryState} />
            </div>
            {detail.nameAr ? <p className="text-sm text-muted-foreground" dir="rtl">{detail.nameAr}</p> : null}
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <Link href={buildStudentsHref({ countryCode: detail.countryCode })} className="inline-flex items-center hover:text-primary hover:underline">
                <CountryLabel code={detail.countryCode} name={detail.countryName} size="sm" />
              </Link>
              <span aria-hidden="true">·</span>
              <Link href={buildStudentsHref({ levelCode: detail.levelCode })} className="hover:text-primary hover:underline">
                {detail.levelName}
              </Link>
              <span aria-hidden="true">·</span>
              <Link href={buildStudentsHref({ assignedTo: detail.assignedToId })} className="hover:text-primary hover:underline">
                {detail.assignedToName}
              </Link>
            </div>
          </div>
        </div>
        <StudentHeaderActions detail={detail} onOpenReassign={onOpenReassign} onOpenArchive={onOpenArchive} onOpenDelete={onOpenDelete} />
      </CardContent>
    </Card>
  );
}
