"use client";

import * as React from "react";
import { AlertTriangle, Calendar, CheckSquare, FileText, NotebookPen, Pencil, Plus, RefreshCw, Sparkles, Trash2, User } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DatePicker } from "@/components/ui/date-picker";
import { FormField, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { TONE_TEXT, type Tone } from "@/components/ui/tone";
import { Link, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { deleteStudentNoteItemAction, rebuildStudentNotesAction, saveStudentNoteItemAction } from "../actions";
import { STUDENT_NOTE_KINDS, type StudentNoteItem, type StudentNoteKind, type StudentNotesRecord } from "../types";

const KIND_ICONS: Record<StudentNoteKind, typeof CheckSquare> = {
  pending_action: CheckSquare,
  deadline: Calendar,
  risk: AlertTriangle,
  fact: FileText,
};

const KIND_TONES: Record<StudentNoteKind, Tone> = {
  pending_action: "warning",
  deadline: "warning",
  risk: "danger",
  fact: "neutral",
};

function NoteItemRow({
  studentId,
  item,
  canEdit,
  onEdit,
  onDelete,
}: {
  studentId: string;
  item: StudentNoteItem;
  canEdit: boolean;
  onEdit: (item: StudentNoteItem) => void;
  onDelete: (itemId: string) => void;
}) {
  const t = useTranslations("assistant.notes");
  const format = useFormatter();
  const Icon = KIND_ICONS[item.kind] ?? FileText;
  const Author = item.edited_by_human ? User : Sparkles;
  return (
    <li className="flex items-start justify-between gap-4 px-4 py-3 sm:px-6">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className={cn("inline-flex items-center gap-1 font-medium", TONE_TEXT[KIND_TONES[item.kind]])}><Icon className="size-3.5" aria-hidden="true" /><span>{t(`kinds.${item.kind}`)}</span></span>
          {item.due_date ? <time dateTime={item.due_date} className="tabular-nums">{format.dateTime(new Date(`${item.due_date}T12:00:00Z`), { dateStyle: "medium" })}</time> : null}
          <span className="inline-flex items-center gap-1"><Author className="size-3" aria-hidden="true" /><span>{t(item.edited_by_human ? "humanBadge" : "aiBadge")}</span></span>
        </div>
        <p dir="auto" className="max-w-prose text-sm text-foreground">{item.text}</p>
        {item.source_email_ids.length > 0 ? (
          <div className="flex flex-wrap gap-3 text-xs">
            {item.source_email_ids.map((eid, idx) => (
              <Link key={eid} href={`/students/${studentId}?tab=emails&email=${eid}`} className="text-primary hover:underline">
                {t("sourceEmailLink", { index: idx + 1 })}
              </Link>
            ))}
          </div>
        ) : null}
      </div>
      {canEdit ? (
        <div className="flex shrink-0 items-center">
          <Button type="button" size="sm" variant="ghost" aria-label={t("editButton")} title={t("editButton")} onClick={() => onEdit(item)}><Pencil className="size-3.5" aria-hidden="true" /></Button>
          <Button type="button" size="sm" variant="ghost" aria-label={t("deleteButton")} title={t("deleteButton")} className="text-danger-fg hover:bg-danger-bg hover:text-danger-fg" onClick={() => onDelete(item.id)}><Trash2 className="size-3.5" aria-hidden="true" /></Button>
        </div>
      ) : null}
    </li>
  );
}

function NoteEditorForm({
  studentId,
  editing,
  onDone,
}: {
  studentId: string;
  editing: StudentNoteItem | null;
  onDone: () => void;
}) {
  const t = useTranslations("assistant.notes");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [kind, setKind] = React.useState<StudentNoteKind>(editing?.kind ?? "pending_action");
  const [text, setText] = React.useState(editing?.text ?? "");
  const [dueDate, setDueDate] = React.useState(editing?.due_date ?? "");
  const [busy, setBusy] = React.useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    const res = await saveStudentNoteItemAction({ studentId, itemId: editing?.id, kind, text: text.trim(), dueDate: dueDate || null, locale });
    setBusy(false);
    if (res.errorKey) toast({ title: t(`errors.${res.errorKey}`), tone: "danger" });
    else { toast({ title: t("savedToast"), tone: "success" }); router.refresh(); onDone(); }
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-1 gap-2.5 border-t border-border bg-surface-subtle px-4 py-4 sm:grid-cols-12 sm:items-end sm:px-6">
      <div className="sm:col-span-3"><FormField id="note-kind" label={t("kindLabel")}><select id="note-kind" value={kind} onChange={(e) => setKind(e.target.value as StudentNoteKind)} className="flex min-h-touch w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground sm:min-h-control">{STUDENT_NOTE_KINDS.map((k) => <option key={k} value={k}>{t(`kinds.${k}`)}</option>)}</select></FormField></div>
      <div className="sm:col-span-4"><FormField id="note-text" label={t("textLabel")}><Input id="note-text" value={text} onChange={(e) => setText(e.target.value)} placeholder={t("textPlaceholder")} required /></FormField></div>
      <div className="sm:col-span-3"><FormField id="note-due" label={t("dueDateLabel")}><DatePicker id="note-due" value={dueDate} onValueChange={setDueDate} /></FormField></div>
      <div className="flex gap-1.5 sm:col-span-2"><Button type="submit" size="sm" disabled={busy} className="flex-1">{t("saveButton")}</Button><Button type="button" size="sm" variant="ghost" onClick={onDone}>{t("cancelButton")}</Button></div>
    </form>
  );
}

function NotesCardHeader(p: { lastBuiltAt: string | null; canEdit: boolean; rebuilding: boolean; onAdd: () => void; onRebuild: () => void }) {
  const t = useTranslations("assistant.notes");
  const format = useFormatter();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-4 sm:px-6">
      <div className="space-y-0.5">
        <CardTitle className="flex items-center gap-2 text-base"><NotebookPen className="size-4 text-muted-foreground" aria-hidden="true" /><span>{t("title")}</span></CardTitle>
        {p.lastBuiltAt ? <p className="text-xs text-muted-foreground">{t("lastBuilt", { time: format.dateTime(new Date(p.lastBuiltAt), { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Tunis" }) })}</p> : null}
      </div>
      {p.canEdit ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="outline" onClick={p.onAdd}><Plus className="size-3.5" aria-hidden="true" /><span>{t("addButton")}</span></Button>
          <Button type="button" size="sm" variant="ghost" disabled={p.rebuilding} onClick={p.onRebuild}><RefreshCw className="size-3.5" aria-hidden="true" /><span>{t("rebuildButton")}</span></Button>
        </div>
      ) : null}
    </div>
  );
}

export function StudentNotesCard({ notes, canEdit }: { notes: StudentNotesRecord; canEdit: boolean }) {
  const t = useTranslations("assistant.notes");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [showForm, setShowForm] = React.useState(false);
  const [editing, setEditing] = React.useState<StudentNoteItem | null>(null);
  const [confirmRebuild, setConfirmRebuild] = React.useState(false);
  const [rebuilding, setRebuilding] = React.useState(false);

  async function handleDelete(itemId: string) {
    const res = await deleteStudentNoteItemAction({ studentId: notes.studentId, itemId, locale });
    if (res.errorKey) toast({ title: t(`errors.${res.errorKey}`), tone: "danger" });
    else { toast({ title: t("deletedToast"), tone: "success" }); router.refresh(); }
  }

  async function handleRebuild() {
    setRebuilding(true);
    const res = await rebuildStudentNotesAction({ studentId: notes.studentId, locale });
    setRebuilding(false);
    setConfirmRebuild(false);
    if (res.errorKey) toast({ title: t(`errors.${res.errorKey}`), tone: "danger" });
    else { toast({ title: t("rebuiltToast"), tone: "success" }); router.refresh(); }
  }

  return (
    <Card className="overflow-hidden">
      <NotesCardHeader lastBuiltAt={notes.lastBuiltAt} canEdit={canEdit} rebuilding={rebuilding} onAdd={() => { setEditing(null); setShowForm(true); }} onRebuild={() => setConfirmRebuild(true)} />
      {showForm ? <NoteEditorForm key={editing?.id ?? "new"} studentId={notes.studentId} editing={editing} onDone={() => { setShowForm(false); setEditing(null); }} /> : null}
      {notes.items.length === 0 ? <p className="px-4 pb-4 text-sm text-muted-foreground sm:px-6">{t("empty")}</p> : (
        <ul className="divide-y divide-border border-t border-border">
          {notes.items.map((item) => <NoteItemRow key={item.id} studentId={notes.studentId} item={item} canEdit={canEdit} onEdit={(it) => { setEditing(it); setShowForm(true); }} onDelete={handleDelete} />)}
        </ul>
      )}
      <ConfirmDialog open={confirmRebuild} onOpenChange={setConfirmRebuild} title={t("rebuildConfirmTitle")} description={t("rebuildConfirmDesc")} confirmLabel={t("rebuildButton")} cancelLabel={t("cancelButton")} onConfirm={handleRebuild} />
    </Card>
  );
}
