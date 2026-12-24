"use client";

import * as React from "react";
import { AlertTriangle, Calendar, CheckSquare, FileText, Pencil, Plus, RefreshCw, Sparkles, Trash2, User } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormField, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { Link, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { deleteStudentNoteItemAction, rebuildStudentNotesAction, saveStudentNoteItemAction } from "../actions";
import { STUDENT_NOTE_KINDS, type StudentNoteItem, type StudentNoteKind, type StudentNotesRecord } from "../types";

const KIND_ICONS: Record<StudentNoteKind, typeof CheckSquare> = {
  pending_action: CheckSquare,
  deadline: Calendar,
  risk: AlertTriangle,
  fact: FileText,
};

const KIND_TONES: Record<StudentNoteKind, "info" | "warning" | "danger" | "neutral"> = {
  pending_action: "info",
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
  const Icon = KIND_ICONS[item.kind] ?? FileText;
  return (
    <div className="flex flex-wrap items-start justify-between gap-2 rounded-control border border-border bg-surface-subtle p-3">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={KIND_TONES[item.kind]}><Icon className="size-3" aria-hidden="true" /><span>{t(`kinds.${item.kind}`)}</span></Badge>
          {item.edited_by_human ? (
            <Badge tone="neutral"><User className="size-3" aria-hidden="true" /><span>{t("humanBadge")}</span></Badge>
          ) : (
            <Badge tone="info"><Sparkles className="size-3" aria-hidden="true" /><span>{t("aiBadge")}</span></Badge>
          )}
          {item.due_date ? <Badge tone="warning" dir="ltr">{item.due_date}</Badge> : null}
        </div>
        <p dir="auto" className="text-sm text-foreground">{item.text}</p>
        {item.source_email_ids.length > 0 ? (
          <div className="flex flex-wrap gap-2 text-xs">
            {item.source_email_ids.map((eid, idx) => (
              <Link key={eid} href={`/students/${studentId}?tab=emails&email=${eid}`} className="text-primary hover:underline">
                {t("sourceEmailLink", { index: idx + 1 })}
              </Link>
            ))}
          </div>
        ) : null}
      </div>
      {canEdit ? (
        <div className="flex items-center gap-1">
          <Button type="button" size="sm" variant="ghost" aria-label={t("editButton")} onClick={() => onEdit(item)}><Pencil className="size-3.5" aria-hidden="true" /></Button>
          <Button type="button" size="sm" variant="ghost" aria-label={t("deleteButton")} onClick={() => onDelete(item.id)}><Trash2 className="size-3.5 text-danger" aria-hidden="true" /></Button>
        </div>
      ) : null}
    </div>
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
    <form onSubmit={submit} className="grid grid-cols-1 gap-2.5 rounded-control border border-border bg-surface p-3 sm:grid-cols-12 sm:items-end">
      <div className="sm:col-span-3"><FormField id="note-kind" label={t("kindLabel")}><select id="note-kind" value={kind} onChange={(e) => setKind(e.target.value as StudentNoteKind)} className="flex min-h-touch w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground">{STUDENT_NOTE_KINDS.map((k) => <option key={k} value={k}>{t(`kinds.${k}`)}</option>)}</select></FormField></div>
      <div className="sm:col-span-5"><FormField id="note-text" label={t("textLabel")}><Input id="note-text" value={text} onChange={(e) => setText(e.target.value)} placeholder={t("textPlaceholder")} required /></FormField></div>
      <div className="sm:col-span-2"><FormField id="note-due" label={t("dueDateLabel")}><Input id="note-due" type="date" dir="ltr" value={dueDate} onChange={(e) => setDueDate(e.target.value)} placeholder="2027-01-15" /></FormField></div>
      <div className="flex gap-1.5 sm:col-span-2"><Button type="submit" size="sm" disabled={busy} className="flex-1">{t("saveButton")}</Button><Button type="button" size="sm" variant="ghost" onClick={onDone}>{t("cancelButton")}</Button></div>
    </form>
  );
}

function NotesCardHeader(p: { lastBuiltAt: string | null; canEdit: boolean; rebuilding: boolean; onAdd: () => void; onRebuild: () => void }) {
  const t = useTranslations("assistant.notes");
  const format = useFormatter();
  return (
    <CardHeader className="flex flex-wrap items-center justify-between gap-2 pb-3">
      <div className="space-y-0.5">
        <CardTitle className="flex items-center gap-2 text-base"><Sparkles className="size-4 text-primary" aria-hidden="true" /><span>{t("title")}</span></CardTitle>
        {p.lastBuiltAt ? <p className="text-xs text-muted-foreground">{t("lastBuilt", { time: format.dateTime(new Date(p.lastBuiltAt), { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Tunis" }) })}</p> : null}
      </div>
      {p.canEdit ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="outline" onClick={p.onAdd}><Plus className="size-3.5" aria-hidden="true" /><span>{t("addButton")}</span></Button>
          <Button type="button" size="sm" variant="outline" disabled={p.rebuilding} onClick={p.onRebuild}><RefreshCw className="size-3.5" aria-hidden="true" /><span>{t("rebuildButton")}</span></Button>
        </div>
      ) : null}
    </CardHeader>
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
    <Card>
      <NotesCardHeader lastBuiltAt={notes.lastBuiltAt} canEdit={canEdit} rebuilding={rebuilding} onAdd={() => { setEditing(null); setShowForm(true); }} onRebuild={() => setConfirmRebuild(true)} />
      <CardContent className="space-y-2.5">
        {showForm ? <NoteEditorForm studentId={notes.studentId} editing={editing} onDone={() => { setShowForm(false); setEditing(null); }} /> : null}
        {notes.items.length === 0 ? <p className="text-sm text-muted-foreground">{t("empty")}</p> : (
          <div className="space-y-2">{notes.items.map((item) => <NoteItemRow key={item.id} studentId={notes.studentId} item={item} canEdit={canEdit} onEdit={(it) => { setEditing(it); setShowForm(true); }} onDelete={handleDelete} />)}</div>
        )}
      </CardContent>
      <ConfirmDialog open={confirmRebuild} onOpenChange={setConfirmRebuild} title={t("rebuildConfirmTitle")} description={t("rebuildConfirmDesc")} confirmLabel={t("rebuildButton")} cancelLabel={t("cancelButton")} onConfirm={handleRebuild} />
    </Card>
  );
}
