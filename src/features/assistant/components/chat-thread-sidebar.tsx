"use client";

import * as React from "react";
import { Pencil, Search, SquarePen, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { ChatThreadSummary } from "../chat/types";

interface ThreadGroup {
  key: "groupToday" | "groupLast7Days" | "groupOlder";
  items: ChatThreadSummary[];
}

function groupThreadsByRecency(threads: ChatThreadSummary[]): ThreadGroup[] {
  const now = Date.now();
  const oneDay = 86_400_000;
  const sevenDays = 7 * oneDay;
  const today: ChatThreadSummary[] = [];
  const last7: ChatThreadSummary[] = [];
  const older: ChatThreadSummary[] = [];
  for (const th of threads) {
    const ts = new Date(th.updatedAt || th.createdAt).getTime();
    const age = Number.isFinite(ts) ? Math.max(0, now - ts) : sevenDays + 1;
    if (age < oneDay) today.push(th);
    else if (age < sevenDays) last7.push(th);
    else older.push(th);
  }
  const out: ThreadGroup[] = [];
  if (today.length > 0) out.push({ key: "groupToday", items: today });
  if (last7.length > 0) out.push({ key: "groupLast7Days", items: last7 });
  if (older.length > 0) out.push({ key: "groupOlder", items: older });
  return out;
}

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
        className="flex items-center gap-1 rounded-control border border-primary-border bg-surface p-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (draft.trim()) p.onRename(draft.trim());
          setEditing(false);
        }}
      >
        <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t("renamePlaceholder")} className="h-7 border-0 bg-transparent px-1.5 text-xs shadow-none focus-visible:ring-0" autoFocus />
        <Button type="submit" size="sm" variant="default" className="h-7 px-2 text-xs">{t("save")}</Button>
      </form>
    );
  }

  return (
    <div
      className={cn(
        "group relative flex items-center gap-1 rounded-lg px-2.5 py-2 text-sm transition-colors duration-fast",
        p.active
          ? "bg-surface text-foreground shadow-sm ring-1 ring-border"
          : "text-foreground/90 hover:bg-muted/80",
      )}
    >
      <button type="button" onClick={p.onSelect} className="min-w-0 flex-1 truncate text-start">
        <span dir="auto" className={cn("block truncate text-sm", p.active ? "font-medium" : "font-normal")}>{p.thread.title}</span>
        {p.thread.studentName ? <span dir="auto" className="block truncate text-xs text-muted-foreground">{p.thread.studentName}</span> : null}
      </button>
      <div className="flex shrink-0 items-center gap-0.5 opacity-70 transition-opacity duration-fast lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
        <Button type="button" size="sm" variant="ghost" aria-label={t("rename")} onClick={() => { setDraft(p.thread.title); setEditing(true); }} className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground">
          <Pencil className="size-3.5" aria-hidden="true" />
        </Button>
        <Button type="button" size="sm" variant="ghost" aria-label={t("delete")} onClick={p.onAskDelete} className="h-6 w-6 p-0 text-muted-foreground hover:bg-danger-bg hover:text-danger-fg">
          <Trash2 className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

function ThreadGroupsList(p: {
  groups: ThreadGroup[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onAskDelete: (th: ChatThreadSummary) => void;
}) {
  const t = useTranslations("assistant.threads");
  if (p.groups.length === 0) return <p className="px-2 py-8 text-center text-xs text-muted-foreground">{t("empty")}</p>;
  return (
    <>
      {p.groups.map((g) => (
        <div key={g.key} className="space-y-1">
          <p className="px-2.5 text-xs font-medium text-muted-foreground">{t(g.key)}</p>
          {g.items.map((th) => (
            <ThreadRow key={th.id} thread={th} active={th.id === p.activeId} onSelect={() => p.onSelect(th.id)} onRename={(title) => p.onRename(th.id, title)} onAskDelete={() => p.onAskDelete(th)} />
          ))}
        </div>
      ))}
    </>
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
  const groups = React.useMemo(() => groupThreadsByRecency(p.threads), [p.threads]);

  return (
    <aside className="flex h-full flex-col gap-2 border-e border-border bg-surface-subtle/60 p-3">
      <Button type="button" variant="outline" size="sm" onClick={p.onNew} className="h-9 w-full justify-start gap-2 rounded-lg border-border bg-surface font-medium text-foreground shadow-sm hover:bg-muted">
        <SquarePen className="size-4 text-primary" aria-hidden="true" />
        <span>{t("newConversation")}</span>
      </Button>
      <div className="relative">
        <Search className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input value={p.search} onChange={(e) => p.onSearch(e.target.value)} placeholder={t("searchPlaceholder")} aria-label={t("searchPlaceholder")} className="h-8 rounded-lg border-border bg-surface/80 ps-8 text-xs shadow-none" />
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto pt-1">
        <ThreadGroupsList groups={groups} activeId={p.activeId} onSelect={p.onSelect} onRename={p.onRename} onAskDelete={setDeleteTarget} />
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
