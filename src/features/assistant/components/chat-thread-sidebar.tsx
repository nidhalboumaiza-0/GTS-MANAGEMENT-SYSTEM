"use client";

import * as React from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { ChatThreadSummary } from "../chat/types";

function ThreadRow(p: {
  thread: ChatThreadSummary;
  active: boolean;
  onSelect: () => void;
  onRename: (title: string) => void;
  onAskDelete: () => void;
}) {
  const t = useTranslations("assistant.threads");
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(p.thread.title);

  if (editing) {
    return (
      <form
        className="flex items-center gap-1 rounded-control border border-primary-border bg-surface p-1.5"
        onSubmit={(e) => { e.preventDefault(); if (draft.trim()) p.onRename(draft.trim()); setEditing(false); }}
      >
        <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t("renamePlaceholder")} className="h-7 text-xs" autoFocus />
        <Button type="submit" size="sm" variant="default" className="h-7 px-2 text-xs">{t("save")}</Button>
      </form>
    );
  }

  return (
    <div className={cn("group flex items-center gap-1 rounded-control px-2 py-1.5 text-sm transition-colors", p.active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "hover:bg-surface-subtle")}>
      <button type="button" onClick={p.onSelect} className="min-w-0 flex-1 truncate text-start">
        <span dir="auto" className="block truncate font-medium">{p.thread.title}</span>
        {p.thread.studentName ? <span dir="auto" className="block truncate text-xs text-muted-foreground">{p.thread.studentName}</span> : null}
      </button>
      <Button type="button" size="sm" variant="ghost" aria-label={t("rename")} onClick={() => { setDraft(p.thread.title); setEditing(true); }} className="h-6 px-1 opacity-70 hover:opacity-100"><Pencil className="size-3" aria-hidden="true" /></Button>
      <Button type="button" size="sm" variant="ghost" aria-label={t("delete")} onClick={p.onAskDelete} className="h-6 px-1 opacity-70 hover:opacity-100"><Trash2 className="size-3 text-danger" aria-hidden="true" /></Button>
    </div>
  );
}

export function ChatThreadSidebar(p: {
  threads: ChatThreadSummary[];
  activeId: string | null;
  search: string;
  onSearch: (q: string) => void;
  onNew: () => void;
  onSelect: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => Promise<void>;
}) {
  const t = useTranslations("assistant.threads");
  const [deleteTarget, setDeleteTarget] = React.useState<ChatThreadSummary | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  return (
    <aside className="flex h-full flex-col gap-2.5 border-e border-border bg-surface p-3">
      <Button type="button" size="sm" onClick={p.onNew} className="w-full justify-start">
        <Plus className="size-4" aria-hidden="true" />
        <span>{t("newConversation")}</span>
      </Button>
      <div className="relative">
        <Search className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input value={p.search} onChange={(e) => p.onSearch(e.target.value)} placeholder={t("searchPlaceholder")} aria-label={t("searchPlaceholder")} className="h-8 ps-8 text-xs" />
      </div>
      <div className="flex-1 space-y-1 overflow-y-auto">
        {p.threads.length === 0 ? <p className="px-2 py-4 text-center text-xs text-muted-foreground">{t("empty")}</p> : p.threads.map((th) => (
          <ThreadRow key={th.id} thread={th} active={th.id === p.activeId} onSelect={() => p.onSelect(th.id)} onRename={(title) => p.onRename(th.id, title)} onAskDelete={() => setDeleteTarget(th)} />
        ))}
      </div>
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        title={t("confirmDeleteTitle")}
        description={t("confirmDeleteDesc", { title: deleteTarget?.title ?? "" })}
        pending={deleting}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setDeleting(true);
          await p.onDelete(deleteTarget.id);
          setDeleting(false);
          setDeleteTarget(null);
        }}
      />
    </aside>
  );
}
