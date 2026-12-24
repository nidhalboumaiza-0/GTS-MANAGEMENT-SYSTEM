"use client";

import * as React from "react";
import { Calendar, CheckCircle2, Circle, Mail, Plus, RotateCcw } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { Link, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { createStudentTaskAction, toggleStudentTaskAction, undoEmailAiChangeAction } from "../ai/actions";
import { studentEmailHref } from "../mail-params";
import type { EmailAiChangeItem, StudentTaskItem } from "../types";
import { AiMarker } from "./mail/ai-marker";
import { useMailDates } from "./mail/mail-dates";
import { useChangeSentence } from "./mail/use-change-sentence";

function StudentTaskRow({
  studentId,
  task,
  canEdit,
  disabled,
  onToggle,
}: {
  studentId: string;
  task: StudentTaskItem;
  canEdit: boolean;
  disabled: boolean;
  onToggle: (t: StudentTaskItem) => void;
}) {
  const t = useTranslations("emails");
  const { aiText, day } = useMailDates();
  const isDone = Boolean(task.doneAt);
  return (
    <li className={cn("flex flex-wrap items-center justify-between gap-2 rounded-control border border-border px-3 py-2", isDone && "opacity-65")}>
      <button
        type="button"
        disabled={!canEdit || disabled}
        onClick={() => onToggle(task)}
        className="flex min-w-0 flex-1 items-center gap-2 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {isDone ? <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden="true" /> : <Circle className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
        <span className={cn("text-sm font-medium text-foreground", isDone && "line-through")}>{task.createdByAi ? aiText(task.title) : task.title}</span>
      </button>
      <div className="flex flex-wrap items-center gap-1.5">
        {task.createdByAi ? <AiMarker label={t("aiBadge")} /> : null}
        {task.dueDate ? <Badge tone="warning"><Calendar className="size-3" aria-hidden="true" /><span>{day(task.dueDate, "medium")}</span></Badge> : null}
        {task.sourceEmailId ? (
          <Link href={studentEmailHref(studentId, task.sourceEmailId)} aria-label={t("tasks.sourceEmail")} className="inline-flex size-7 items-center justify-center rounded-control border border-border text-muted-foreground hover:bg-muted hover:text-foreground">
            <Mail className="size-3.5" aria-hidden="true" />
          </Link>
        ) : null}
      </div>
    </li>
  );
}

function QuickAddTaskForm({ studentId, onCreated }: { studentId: string; onCreated: () => void }) {
  const t = useTranslations("emails");
  const locale = useLocale() as AppLocale;
  const { toast } = useToast();
  const [title, setTitle] = React.useState("");
  const [dueDate, setDueDate] = React.useState("");
  const [adding, setAdding] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || adding) return;
    setAdding(true);
    const res = await createStudentTaskAction({ studentId, title: title.trim(), dueDate: dueDate || null, locale });
    setAdding(false);
    if (res.errorKey) { toast({ title: t(`errors.${res.errorKey}`), tone: "danger" }); return; }
    setTitle("");
    setDueDate("");
    onCreated();
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row">
      <Input aria-label={t("tasks.addLabel")} placeholder={t("tasks.addPlaceholder")} value={title} onChange={(e) => setTitle(e.target.value)} className="flex-1" />
      <Input type="date" dir="ltr" aria-label={t("tasks.dueDateLabel")} placeholder={t("tasks.dueDatePlaceholder")} value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="sm:w-44" />
      <Button type="submit" size="sm" disabled={adding || !title.trim()}><Plus className="size-4" aria-hidden="true" /><span>{t("tasks.addButton")}</span></Button>
    </form>
  );
}

function ActiveAiChangesList({ changes, canEdit, busyId, onUndo }: { changes: EmailAiChangeItem[]; canEdit: boolean; busyId: string | null; onUndo: (id: string) => void }) {
  const t = useTranslations("emails");
  const describe = useChangeSentence();
  if (changes.length === 0) return null;
  return (
    <div className="space-y-2 border-t border-border pt-3">
      <p className="text-xs font-medium text-muted-foreground">{t("aiUndo.sectionTitle")}</p>
      {changes.slice(0, 5).map((c) => (
        <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border bg-surface-subtle px-2.5 py-1.5 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span dir="auto" className="text-foreground">{describe(c)}</span>
            {c.appliedBy === "ai" ? <AiMarker label={t("aiBadge")} /> : null}
          </div>
          {canEdit ? (
            <Button type="button" size="sm" variant="outline" disabled={busyId === c.id} onClick={() => onUndo(c.id)}>
              <RotateCcw className="size-3.5" aria-hidden="true" /><span>{t("aiUndo.button")}</span>
            </Button>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function VisaAiNoteBanner({ note }: { note: string | null }) {
  const t = useTranslations("emails");
  const { aiText } = useMailDates();
  if (!note) return null;
  return (
    <div className="flex items-start gap-2 rounded-control border border-primary-border bg-primary-subtle px-3 py-2 text-xs text-foreground">
      <AiMarker label={t("aiBadge")} className="shrink-0" />
      <span dir="auto">{aiText(note)}</span>
    </div>
  );
}

export function StudentTasksCard({
  studentId,
  tasks,
  aiChanges,
  visaAiNote,
  canEdit,
}: {
  studentId: string;
  tasks: StudentTaskItem[];
  aiChanges: EmailAiChangeItem[];
  visaAiNote: string | null;
  canEdit: boolean;
}) {
  const t = useTranslations("emails");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const activeAiChanges = aiChanges.filter((c) => !c.undoneAt);

  async function runBusyAction(id: string, fn: () => Promise<{ errorKey?: string }>, successTitle?: string) {
    if (!canEdit) return;
    setBusyId(id);
    const res = await fn();
    setBusyId(null);
    if (res.errorKey) toast({ title: t(`errors.${res.errorKey}`), tone: "danger" });
    else { if (successTitle) toast({ title: successTitle, tone: "success" }); router.refresh(); }
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>{t("tasks.title")}</CardTitle>
          <Badge tone="neutral">{tasks.filter((x) => !x.doneAt).length}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <VisaAiNoteBanner note={visaAiNote} />
        {tasks.length === 0 ? (
          <p className="text-xs text-muted-foreground">{t("tasks.empty")}</p>
        ) : (
          <ul className="space-y-2">
            {tasks.map((task) => <StudentTaskRow key={task.id} studentId={studentId} task={task} canEdit={canEdit} disabled={busyId === task.id} onToggle={(x) => runBusyAction(x.id, () => toggleStudentTaskAction({ taskId: x.id, done: !x.doneAt, locale }))} />)}
          </ul>
        )}
        {canEdit ? <QuickAddTaskForm studentId={studentId} onCreated={() => router.refresh()} /> : null}
        <ActiveAiChangesList changes={activeAiChanges} canEdit={canEdit} busyId={busyId} onUndo={(cid) => runBusyAction(cid, () => undoEmailAiChangeAction({ changeId: cid, locale }), t("aiUndo.success"))} />
      </CardContent>
    </Card>
  );
}
