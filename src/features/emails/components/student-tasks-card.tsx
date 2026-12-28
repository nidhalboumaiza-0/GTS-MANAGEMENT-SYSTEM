"use client";

import * as React from "react";
import { Calendar, CheckCircle2, Circle, ListTodo, Mail, Plus, RotateCcw } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { PaneSection } from "@/components/ui/pane-section";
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

function getTaskDueDateTone(dueDate: string, isDone: boolean): string {
  if (isDone) return "text-muted-foreground";
  const todayIso = new Date().toLocaleDateString("sv-SE", { timeZone: "Africa/Tunis" });
  return dueDate < todayIso ? "text-danger-fg" : "text-warning-fg";
}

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
  const titleText = task.createdByAi ? aiText(task.title) : task.title;
  return (
    <li className={cn("flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5 sm:px-6", isDone && "opacity-65")}>
      <button
        type="button"
        disabled={!canEdit || disabled}
        onClick={() => onToggle(task)}
        className="flex min-h-touch min-w-0 flex-1 basis-60 items-center gap-2.5 rounded-sm text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0"
      >
        {isDone ? <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden="true" /> : <Circle className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
        <span className={cn("text-sm font-medium text-foreground", isDone && "line-through")}>{titleText}</span>
      </button>
      <div className="flex flex-wrap items-center gap-3">
        {task.createdByAi ? <AiMarker label={t("aiBadge")} /> : null}
        {task.dueDate ? <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium tabular-nums", getTaskDueDateTone(task.dueDate, isDone))}><Calendar className="size-3.5" aria-hidden="true" /><span>{day(task.dueDate, "medium")}</span></span> : null}
        {task.sourceEmailId ? (
          <Link href={studentEmailHref(studentId, task.sourceEmailId)} aria-label={t("tasks.sourceEmail")} className="inline-flex size-touch items-center justify-center rounded-control text-muted-foreground hover:bg-muted hover:text-foreground sm:size-8">
            <Mail className="size-4" aria-hidden="true" />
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
    <form onSubmit={handleSubmit} className="flex flex-col gap-2 border-t border-border bg-surface-subtle/40 px-4 py-3.5 sm:flex-row sm:items-center sm:px-6">
      <Input aria-label={t("tasks.addLabel")} placeholder={t("tasks.addPlaceholder")} value={title} onChange={(e) => setTitle(e.target.value)} className="flex-1" />
      <DatePicker value={dueDate} onValueChange={setDueDate} placeholder={t("tasks.dueDatePlaceholder")} className="sm:w-48" />
      <Button type="submit" size="sm" className="shrink-0" disabled={adding || !title.trim()}><Plus className="size-4" aria-hidden="true" /><span>{t("tasks.addButton")}</span></Button>
    </form>
  );
}

function ActiveAiChangesList({ changes, canEdit, busyId, onUndo }: { changes: EmailAiChangeItem[]; canEdit: boolean; busyId: string | null; onUndo: (id: string) => void }) {
  const t = useTranslations("emails");
  const describe = useChangeSentence();
  if (changes.length === 0) return null;
  return (
    <PaneSection as="h4" icon={RotateCcw} title={t("aiUndo.sectionTitle")} className="space-y-1">
      <ul className="divide-y divide-border">
        {changes.slice(0, 5).map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-1.5">
            <p className="flex min-w-0 flex-1 basis-60 flex-wrap items-center gap-x-2 text-sm">
              <span dir="auto" className="text-foreground">{describe(c)}</span>
              {c.appliedBy === "ai" ? <AiMarker label={t("aiBadge")} /> : null}
            </p>
            {canEdit ? (
              <Button type="button" size="sm" variant="ghost" className="-me-3" disabled={busyId === c.id} onClick={() => onUndo(c.id)}>
                <span>{t("aiUndo.button")}</span>
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </PaneSection>
  );
}

function VisaAiNoteBanner({ note }: { note: string | null }) {
  const t = useTranslations("emails");
  const { aiText } = useMailDates();
  if (!note) return null;
  return (
    <div className="flex items-start gap-2 border-t border-border bg-surface-subtle px-4 py-3 text-sm text-foreground sm:px-6">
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
    <Card className="overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-4 sm:px-6">
        <ListTodo className="size-4 text-muted-foreground" aria-hidden="true" />
        <CardTitle>
          {t("tasks.title")} <span className="font-normal tabular-nums text-muted-foreground">({tasks.filter((x) => !x.doneAt).length})</span>
        </CardTitle>
      </div>
      <VisaAiNoteBanner note={visaAiNote} />
      {tasks.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-muted-foreground sm:px-6">{t("tasks.empty")}</p>
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {tasks.map((task) => <StudentTaskRow key={task.id} studentId={studentId} task={task} canEdit={canEdit} disabled={busyId === task.id} onToggle={(x) => runBusyAction(x.id, () => toggleStudentTaskAction({ taskId: x.id, done: !x.doneAt, locale }))} />)}
        </ul>
      )}
      {canEdit ? <QuickAddTaskForm studentId={studentId} onCreated={() => router.refresh()} /> : null}
      <ActiveAiChangesList changes={activeAiChanges} canEdit={canEdit} busyId={busyId} onUndo={(cid) => runBusyAction(cid, () => undoEmailAiChangeAction({ changeId: cid, locale }), t("aiUndo.success"))} />
    </Card>
  );
}
