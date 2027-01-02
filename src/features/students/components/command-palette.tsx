"use client";

import * as React from "react";
import { Search, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { globalCommandSearchAction, type GlobalSearchUniversityHit } from "../search-actions";
import { buildStudentsHref } from "../search-filters";
import type { GlobalSearchStudentHit } from "../types";
import {
  buildPalettePages,
  filterPalettePages,
  loadRecentQueries,
  loadRecentStudents,
  saveRecentQuery,
  saveRecentStudent,
  type PaletteFlatAction,
} from "./command-palette-helpers";
import { PaletteResultsList } from "./command-palette-rows";

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

function usePaletteKeyboardShortcut(onToggleOpen: () => void, onOpen: () => void) {
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onToggleOpen();
        return;
      }
      if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !isEditableTarget(e.target)) {
        e.preventDefault();
        onOpen();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onToggleOpen, onOpen]);
}

function buildFlatActions(opts: {
  query: string;
  recentQueries: string[];
  recentStudents: GlobalSearchStudentHit[];
  students: GlobalSearchStudentHit[];
  universities: GlobalSearchUniversityHit[];
  trainingCentres: GlobalSearchUniversityHit[];
  pages: ReturnType<typeof buildPalettePages>;
}): PaletteFlatAction[] {
  const trimmed = opts.query.trim();
  if (!trimmed) {
    return [
      ...opts.recentQueries.map((q): PaletteFlatAction => ({ kind: "recentQuery", id: q, query: q })),
      ...opts.recentStudents.map((hit): PaletteFlatAction => ({ kind: "student", id: hit.id, hit })),
      ...opts.pages.map((page): PaletteFlatAction => ({ kind: "page", id: page.id, page })),
    ];
  }
  const items: PaletteFlatAction[] = [
    ...opts.students.map((hit): PaletteFlatAction => ({ kind: "student", id: hit.id, hit })),
    ...opts.universities.map((hit): PaletteFlatAction => ({ kind: "university", id: hit.id, hit })),
    ...opts.trainingCentres.map((hit): PaletteFlatAction => ({ kind: "trainingCentre", id: hit.id, hit })),
    ...opts.pages.map((page): PaletteFlatAction => ({ kind: "page", id: page.id, page })),
  ];
  if (opts.students.length > 0) items.push({ kind: "viewAll", id: "all", query: trimmed });
  return items;
}

function PaletteTriggerButton({ onOpen, label, placeholder }: { onOpen: () => void; label: string; placeholder: string }) {
  return (
    <>
      <Button type="button" variant="outline" size="icon" aria-label={label} onClick={onOpen} className="sm:hidden">
        <Search className="size-4" aria-hidden="true" />
      </Button>
      <button
        type="button"
        aria-label={label}
        onClick={onOpen}
        className="hidden h-control-md items-center justify-between gap-3 rounded-full border border-border bg-surface-muted px-3.5 text-sm text-muted-foreground transition-colors duration-fast hover:border-border-strong hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:inline-flex sm:gts-search-pill"
      >
        <span className="inline-flex min-w-0 items-center gap-2">
          <Search className="size-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{placeholder}</span>
        </span>
        <span className="hidden shrink-0 items-center gap-1 md:inline-flex" dir="ltr">
          <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-xs text-muted-foreground">/</kbd>
          <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-xs text-muted-foreground">Ctrl K</kbd>
        </span>
      </button>
    </>
  );
}

function useCommandSearchQuery(open: boolean, query: string, locale: AppLocale, initialIsAdmin: boolean) {
  const [result, setResult] = React.useState<{
    query: string;
    students: GlobalSearchStudentHit[];
    universities: GlobalSearchUniversityHit[];
    trainingCentres: GlobalSearchUniversityHit[];
    isAdmin: boolean;
  }>({ query: "", students: [], universities: [], trainingCentres: [], isAdmin: initialIsAdmin });

  const trimmed = query.trim();

  React.useEffect(() => {
    if (!open || !trimmed) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await globalCommandSearchAction({ query: trimmed, locale });
        if (cancelled) return;
        setResult({
          query: trimmed,
          students: res.students,
          universities: res.universities,
          trainingCentres: res.trainingCentres,
          isAdmin: res.isAdmin || initialIsAdmin,
        });
      } catch {
        if (!cancelled) setResult({ query: trimmed, students: [], universities: [], trainingCentres: [], isAdmin: initialIsAdmin });
      }
    }, 200);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [open, trimmed, locale, initialIsAdmin]);

  const isFresh = Boolean(trimmed) && result.query === trimmed;
  return {
    loading: open && Boolean(trimmed) && !isFresh,
    students: isFresh ? result.students : [],
    universities: isFresh ? result.universities : [],
    trainingCentres: isFresh ? result.trainingCentres : [],
    isAdmin: result.isAdmin,
  };
}

function usePaletteOpenState(
  onOpenRefresh: () => void,
  onResetQuery: () => void,
) {
  const [open, setOpen] = React.useState(false);
  const handleOpenChange = React.useCallback((next: boolean) => {
    setOpen(next);
    if (next) onOpenRefresh();
    else onResetQuery();
  }, [onOpenRefresh, onResetQuery]);

  usePaletteKeyboardShortcut(
    React.useCallback(() => handleOpenChange(!open), [open, handleOpenChange]),
    React.useCallback(() => handleOpenChange(true), [handleOpenChange]),
  );
  return { open, handleOpenChange };
}

function resolveActionHref(item: Exclude<PaletteFlatAction, { kind: "recentQuery" }>): string {
  if (item.kind === "student") return `/students/${item.hit.id}`;
  if (item.kind === "university") return `/universities/${item.hit.id}`;
  if (item.kind === "trainingCentre") return `/training-centres/${item.hit.id}`;
  if (item.kind === "page") return item.page.href;
  return buildStudentsHref({ tab: "all", q: item.query, page: 1 });
}

function CommandPaletteSearchBar({
  inputRef,
  open,
  query,
  label,
  placeholder,
  clearLabel,
  onChange,
  onClear,
  onKeyDown,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  open: boolean;
  query: string;
  label: string;
  placeholder: string;
  clearLabel: string;
  onChange: (next: string) => void;
  onClear: () => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
}) {
  return (
    <div className="flex items-center gap-2 border-b border-border px-4 py-3 pe-12">
      <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <input ref={inputRef} autoFocus type="search" role="combobox" aria-expanded={open} aria-controls="gts-command-list" aria-label={label} placeholder={placeholder} value={query} onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown} className="h-9 w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none" />
      {query ? <button type="button" aria-label={clearLabel} onClick={onClear} className="rounded p-1 text-muted-foreground hover:text-foreground"><X className="size-3.5" aria-hidden="true" /></button> : null}
    </div>
  );
}

export function CommandPalette({ isAdmin: initialIsAdmin = false }: { isAdmin?: boolean }) {
  const tShell = useTranslations("shell");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [recentQueries, setRecentQueries] = React.useState<string[]>([]);
  const [recentStudents, setRecentStudents] = React.useState<GlobalSearchStudentHit[]>([]);
  const { open, handleOpenChange } = usePaletteOpenState(
    React.useCallback(() => { setRecentQueries(loadRecentQueries()); setRecentStudents(loadRecentStudents()); setActiveIndex(0); }, []),
    React.useCallback(() => setQuery(""), []),
  );

  const search = useCommandSearchQuery(open, query, locale, initialIsAdmin);
  const pages = filterPalettePages(buildPalettePages(search.isAdmin, (k) => tShell(`nav.${k}`)), query);
  const flatItems = buildFlatActions({ query, recentQueries, recentStudents, students: search.students, universities: search.universities, trainingCentres: search.trainingCentres, pages });

  function activateItem(item: PaletteFlatAction) {
    if (item.kind === "recentQuery") { setQuery(item.query); setActiveIndex(0); inputRef.current?.focus(); return; }
    if (query.trim()) saveRecentQuery(query);
    if (item.kind === "student") saveRecentStudent(item.hit);
    handleOpenChange(false);
    router.push(resolveActionHref(item));
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" && flatItems.length > 0) { e.preventDefault(); setActiveIndex((i) => (i + 1) % flatItems.length); }
    else if (e.key === "ArrowUp" && flatItems.length > 0) { e.preventDefault(); setActiveIndex((i) => (i <= 0 ? flatItems.length - 1 : i - 1)); }
    else if (e.key === "Enter" && flatItems[activeIndex]) { e.preventDefault(); activateItem(flatItems[activeIndex]); }
  }

  return (
    <>
      <PaletteTriggerButton onOpen={() => handleOpenChange(true)} label={tShell("searchLabel")} placeholder={tShell("searchPlaceholder")} />
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent aria-describedby={undefined} onOpenAutoFocus={(e) => { e.preventDefault(); inputRef.current?.focus(); }} className="inset-0 top-0 h-dvh max-w-none translate-y-0 rounded-none p-0 sm:inset-x-0 sm:top-1/2 sm:h-auto sm:max-w-xl sm:-translate-y-1/2 sm:rounded-modal sm:p-0">
          <DialogTitle className="sr-only">{tShell("searchLabel")}</DialogTitle>
          <CommandPaletteSearchBar inputRef={inputRef} open={open} query={query} label={tShell("searchLabel")} placeholder={tShell("searchPlaceholder")} clearLabel={tShell("searchClear")} onChange={(v) => { setQuery(v); setActiveIndex(0); }} onClear={() => setQuery("")} onKeyDown={handleKeyDown} />
          <div id="gts-command-list" role="listbox" aria-label={tShell("searchLabel")} className="max-h-96 overflow-y-auto">
            <PaletteResultsList query={query} loading={search.loading} flatItems={flatItems} activeIndex={activeIndex} recentQueries={recentQueries} recentStudents={recentStudents} students={search.students} universities={search.universities} trainingCentres={search.trainingCentres} pages={pages} onActivate={activateItem} />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
