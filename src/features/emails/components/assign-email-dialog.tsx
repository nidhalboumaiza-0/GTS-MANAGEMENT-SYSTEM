"use client";

import * as React from "react";
import { Check, Search } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { CountryFlag } from "@/components/ui/country-flag";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormField, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { assignEmailToStudentAction, searchStudentsForAssignAction } from "../actions";
import type { AssignableStudentOption, EmailListItem } from "../types";

function StudentAssignList({
  students,
  assigningId,
  onPick,
}: {
  students: AssignableStudentOption[];
  assigningId: string | null;
  onPick: (studentId: string) => void;
}) {
  const t = useTranslations("emails");
  if (students.length === 0) {
    return <p className="py-4 text-center text-sm text-muted-foreground">{t("assign.noResults")}</p>;
  }
  return (
    <ul className="max-h-72 space-y-1.5 overflow-y-auto">
      {students.map((s) => (
        <li key={s.id} className="flex items-center justify-between gap-2 rounded-control border border-border bg-surface p-2.5">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2">
              <CountryFlag code={s.countryCode} />
              <span className="truncate text-sm font-medium text-foreground">{s.fullName}</span>
              {s.nameAr ? <span className="truncate text-xs text-muted-foreground" dir="rtl">{s.nameAr}</span> : null}
            </div>
            <p className="truncate text-xs text-muted-foreground" dir="ltr">
              {s.applicationEmail ?? s.personalEmail ?? "—"}
            </p>
          </div>
          <Button type="button" size="sm" disabled={assigningId !== null} onClick={() => onPick(s.id)}>
            <Check className="size-3.5" aria-hidden="true" />
            <span>{assigningId === s.id ? t("assign.assigning") : t("assign.pick")}</span>
          </Button>
        </li>
      ))}
    </ul>
  );
}

function useAssignStudentSearch() {
  const [query, setQuery] = React.useState("");
  const [students, setStudents] = React.useState<AssignableStudentOption[]>([]);
  const [loading, setLoading] = React.useState(true);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    let active = true;
    searchStudentsForAssignAction({ query: "" }).then((res) => {
      if (!active) return;
      setStudents(res.items);
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  function onQueryChange(next: string) {
    setQuery(next);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      setLoading(true);
      const res = await searchStudentsForAssignAction({ query: next });
      setStudents(res.items);
      setLoading(false);
    }, 200);
  }

  return { query, students, loading, onQueryChange };
}

function AssignDialogBody({ email, onDone }: { email: EmailListItem; onDone: () => void }) {
  const t = useTranslations("emails");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const { query, students, loading, onQueryChange } = useAssignStudentSearch();
  const [assigningId, setAssigningId] = React.useState<string | null>(null);

  async function handleAssign(studentId: string) {
    setAssigningId(studentId);
    const res = await assignEmailToStudentAction({ emailId: email.id, studentId, locale });
    setAssigningId(null);
    if (res.errorKey) return toast({ title: t(`errors.${res.errorKey}`), tone: "danger" });
    toast({ title: t("assign.successToast"), tone: "success" });
    onDone();
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <FormField id="assign-student-search" label={t("assign.searchLabel")}>
        <div className="relative">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input id="assign-student-search" value={query} onChange={(e) => onQueryChange(e.target.value)} placeholder={t("assign.searchPlaceholder")} className="ps-9" />
        </div>
      </FormField>
      {loading ? <p className="py-4 text-center text-sm text-muted-foreground">{t("assign.loading")}</p> : <StudentAssignList students={students} assigningId={assigningId} onPick={handleAssign} />}
    </div>
  );
}

export function AssignEmailDialog({
  email,
  onOpenChange,
}: {
  email: EmailListItem | null;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("emails");
  return (
    <Dialog open={email !== null} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("assign.title")}</DialogTitle>
          <DialogDescription>{email?.subject || t("noSubject")}</DialogDescription>
        </DialogHeader>
        {email ? <AssignDialogBody email={email} onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}
