"use client";

import * as React from "react";
import { PlusCircle } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { StudentAvatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { CountryFlag } from "@/components/ui/country-flag";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Link, useRouter } from "@/i18n/navigation";
import type { StartApplicationStudentOption, UniversityAgencyHistory } from "../types";
import { ApplicationStatusBadge } from "./application-status-badge";

function StartApplicationDialogBody({
  universityId, students, onClose,
}: {
  universityId: string; students: StartApplicationStudentOption[]; onClose: () => void;
}) {
  const t = useTranslations("applications.startFromExplorer");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const [studentId, setStudentId] = React.useState("");

  function handleContinue() {
    if (!studentId) return;
    onClose();
    router.push(`/students/${studentId}?tab=applications&newAppFor=${universityId}`);
  }

  return (
    <>
      <div className="mt-4 space-y-2">
        <label htmlFor="explorer-start-student" className="text-sm font-medium text-foreground">{t("studentLabel")}</label>
        <Combobox
          id="explorer-start-student"
          value={studentId}
          onValueChange={setStudentId}
          options={students.map((s) => ({
            value: s.id,
            label: `${s.fullName} — ${s.countryName} (${s.levelName})`,
            icon: <CountryFlag code={s.countryCode} size="sm" />,
          }))}
          placeholder={t("studentPlaceholder")}
          searchPlaceholder={t("searchStudent")}
          emptyText={t("noEditableStudents")}
        />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>{tCommon("cancel")}</Button>
        <Button type="button" disabled={!studentId} onClick={handleContinue}>{t("continueButton")}</Button>
      </DialogFooter>
    </>
  );
}

export function StartApplicationButton({
  universityId, universityName, students,
}: {
  universityId: string; universityName: string; students: StartApplicationStudentOption[];
}) {
  const t = useTranslations("applications.startFromExplorer");
  const [open, setOpen] = React.useState(false);

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <PlusCircle className="size-4" aria-hidden="true" />
        <span>{t("buttonLabel")}</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("dialogTitle", { university: universityName })}</DialogTitle>
            <DialogDescription>{t("dialogDescription")}</DialogDescription>
          </DialogHeader>
          {open ? <StartApplicationDialogBody key={universityId} universityId={universityId} students={students} onClose={() => setOpen(false)} /> : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function UniversityAgencyHistoryPanel({ history }: { history: UniversityAgencyHistory }) {
  const t = useTranslations("applications.agencyHistory");
  const format = useFormatter();
  if (history.totalCount === 0) return <p className="text-sm text-muted-foreground">{t("empty")}</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Badge tone="neutral">{t("totalApplied", { count: history.totalCount })}</Badge>
        <Badge tone="success">{t("accepted", { count: history.acceptedCount })}</Badge>
        <Badge tone="danger">{t("refused", { count: history.refusedCount })}</Badge>
        {history.submittedCount > 0 ? <Badge tone="info">{t("submitted", { count: history.submittedCount })}</Badge> : null}
      </div>
      <ul className="divide-y divide-border">
        {history.entries.map((entry) => (
          <li key={entry.applicationId} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
            <div className="flex min-w-0 items-center gap-2.5">
              <Link href={`/students/${entry.studentId}?tab=applications`} className="shrink-0 rounded-full">
                <StudentAvatar name={entry.studentName} photoUrl={entry.photoUrl} seed={entry.studentId} size="sm" />
              </Link>
              <div className="min-w-0 space-y-0.5">
                <Link href={`/students/${entry.studentId}?tab=applications`} className="font-medium text-primary hover:underline">{entry.studentName}</Link>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <span>{entry.levelName}</span>
                  {entry.programName ? <><span aria-hidden="true">·</span><span>{entry.programName}</span></> : null}
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{format.dateTime(new Date(`${entry.appliedOn}T12:00:00Z`), { dateStyle: "medium" })}</span>
                </div>
              </div>
            </div>
            <ApplicationStatusBadge status={entry.status} />
          </li>
        ))}
      </ul>
    </div>
  );
}
