"use client";

import * as React from "react";
import { Pencil, Pin, Plus, Trash2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { PinnedFact } from "../chat/types";

function PinEditorForm({ initial, onSave, onCancel }: { initial?: PinnedFact | null; onSave: (fact: PinnedFact) => void; onCancel: () => void }) {
  const t = useTranslations("assistant.pinned");
  const [label, setLabel] = React.useState(initial?.label ?? "");
  const [value, setValue] = React.useState(initial?.value ?? "");
  const [kind, setKind] = React.useState<PinnedFact["kind"]>(initial?.kind ?? "note");

  return (
    <form
      className="flex flex-wrap items-center gap-1.5 rounded-control border border-primary-border bg-surface p-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!label.trim() || !value.trim()) return;
        onSave({ id: initial?.id ?? `pin-${Date.now()}`, label: label.trim(), value: value.trim(), kind });
      }}
    >
      <select value={kind} onChange={(e) => setKind(e.target.value as PinnedFact["kind"])} aria-label={t("kindLabel")} className="h-8 rounded-control border border-border-strong bg-surface px-2 text-xs text-foreground">
        {(["student", "task", "decision", "date", "amount", "ref", "note"] as const).map((k) => <option key={k} value={k}>{t(`kinds.${k}`)}</option>)}
      </select>
      <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t("labelPlaceholder")} aria-label={t("labelPlaceholder")} className="h-8 w-32 text-xs" />
      <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder={t("valuePlaceholder")} aria-label={t("valuePlaceholder")} className="h-8 min-w-40 flex-1 text-xs" />
      <Button type="submit" size="sm" className="h-8 px-2 text-xs">{t("save")}</Button>
      <Button type="button" size="sm" variant="ghost" onClick={onCancel} aria-label={t("cancel")} className="h-8 px-1.5"><X className="size-3.5" aria-hidden="true" /></Button>
    </form>
  );
}

export function PinnedFactsBlock({ pinned, onUpdate }: { pinned: PinnedFact[]; onUpdate: (next: PinnedFact[]) => Promise<void> }) {
  const t = useTranslations("assistant.pinned");
  const [adding, setAdding] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [open, setOpen] = React.useState(pinned.length > 0);

  if (!open && pinned.length === 0) {
    return (
      <div className="flex items-center justify-end border-b border-border px-3 py-1">
        <Button type="button" size="sm" variant="ghost" onClick={() => { setOpen(true); setAdding(true); }} className="h-6 px-2 text-xs text-muted-foreground">
          <Pin className="size-3" aria-hidden="true" />
          <span>{t("addButton")}</span>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-1.5 border-b border-border bg-surface-subtle px-3 py-2 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-foreground"><Pin className="size-3.5 text-primary" aria-hidden="true" /><span>{t("title", { count: pinned.length })}</span></span>
        <Button type="button" size="sm" variant="ghost" onClick={() => { setEditingId(null); setAdding(true); }} className="h-6 px-2 text-xs"><Plus className="size-3" aria-hidden="true" /><span>{t("addButton")}</span></Button>
      </div>
      {adding ? <PinEditorForm onSave={async (fact) => { await onUpdate([...pinned, fact]); setAdding(false); }} onCancel={() => setAdding(false)} /> : null}
      <ul className="flex flex-wrap gap-1.5">
        {pinned.map((f) => editingId === f.id ? (
          <li key={f.id} className="w-full"><PinEditorForm initial={f} onSave={async (next) => { await onUpdate(pinned.map((x) => (x.id === f.id ? next : x))); setEditingId(null); }} onCancel={() => setEditingId(null)} /></li>
        ) : (
          <li key={f.id} className="inline-flex max-w-full items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs">
            <span className="font-medium text-muted-foreground">{f.label}:</span>
            <span dir="auto" className="truncate font-medium text-foreground">{f.value}</span>
            <button type="button" aria-label={t("edit")} onClick={() => setEditingId(f.id)} className="ms-0.5 text-muted-foreground hover:text-foreground"><Pencil className="size-2.5" aria-hidden="true" /></button>
            <button type="button" aria-label={t("remove")} onClick={() => onUpdate(pinned.filter((x) => x.id !== f.id))} className="text-muted-foreground hover:text-danger"><Trash2 className="size-2.5" aria-hidden="true" /></button>
          </li>
        ))}
      </ul>
    </div>
  );
}
