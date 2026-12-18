"use client";

import * as React from "react";
import { Search, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { StudentAvatar } from "@/components/ui/avatar";
import { FileStatusBadge } from "@/components/ui/badge";
import { CountryLabel } from "@/components/ui/country-flag";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { globalStudentSearchAction } from "../search-actions";
import { buildStudentsHref } from "../search-filters";
import type { GlobalSearchStudentHit } from "../types";

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

function SearchHitRow({
  hit,
  active,
  onSelect,
}: {
  hit: GlobalSearchStudentHit;
  active: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      onClick={() => onSelect(hit.id)}
      className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-start text-sm transition-colors ${
        active ? "bg-surface-muted" : "hover:bg-surface-muted/70"
      }`}
    >
      <StudentAvatar name={hit.fullName} photoUrl={hit.photoUrl} seed={hit.id} size="md" />
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate font-medium text-foreground">{hit.fullName}</span>
          {hit.nameAr ? (
            <span className="truncate text-xs text-muted-foreground" dir="rtl">
              {hit.nameAr}
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <CountryLabel code={hit.countryCode} name={hit.countryName} />
          <span>·</span>
          <span>{hit.levelName}</span>
          {hit.maskedPassport ? (
            <>
              <span>·</span>
              <span className="font-mono" dir="ltr">
                {hit.maskedPassport}
              </span>
            </>
          ) : null}
        </div>
      </div>
      <FileStatusBadge status={hit.status} />
    </button>
  );
}

function SearchDropdownPanel(p: {
  id: string;
  loading: boolean;
  hits: GlobalSearchStudentHit[];
  activeIndex: number;
  query: string;
  onSelectHit: (id: string) => void;
  onViewAll: () => void;
}) {
  const tShell = useTranslations("shell");
  return (
    <div id={p.id} role="listbox" aria-label={tShell("searchLabel")} className="absolute inset-x-0 top-full z-dropdown mt-1.5 overflow-hidden rounded-card border border-border bg-surface shadow-md">
      {p.loading ? (
        <p className="px-3 py-2.5 text-sm text-muted-foreground">{tShell("searchSearching")}</p>
      ) : p.hits.length === 0 ? (
        <p className="px-3 py-2.5 text-sm text-muted-foreground">{tShell("searchEmpty")}</p>
      ) : (
        <>
          <div className="max-h-80 divide-y divide-border overflow-y-auto">
            {p.hits.map((hit, idx) => <SearchHitRow key={hit.id} hit={hit} active={idx === p.activeIndex} onSelect={p.onSelectHit} />)}
          </div>
          <button type="button" onClick={p.onViewAll} className="flex w-full items-center justify-center border-t border-border bg-surface-muted/60 px-3 py-2 text-xs font-medium text-primary hover:bg-surface-muted">
            {tShell("searchViewAll", { query: p.query.trim() })}
          </button>
        </>
      )}
    </div>
  );
}

function useSlashShortcut(inputRef: React.RefObject<HTMLInputElement | null>) {
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || isEditableElement(e.target)) return;
      e.preventDefault();
      inputRef.current?.focus();
      inputRef.current?.select();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inputRef]);
}

function useDebouncedSearch(query: string, locale: AppLocale) {
  const [loading, setLoading] = React.useState(false);
  const [hits, setHits] = React.useState<GlobalSearchStudentHit[]>([]);

  React.useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      const res = await globalStudentSearchAction({ query: trimmed, locale });
      if (cancelled) return;
      setHits(res.hits);
      setLoading(false);
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, locale]);

  return { loading, hits, resetHits: () => { setHits([]); setLoading(false); } };
}

function useSearchKeyHandler(opts: {
  open: boolean;
  activeIndex: number;
  hits: GlobalSearchStudentHit[];
  setOpen: (v: boolean) => void;
  setActiveIndex: React.Dispatch<React.SetStateAction<number>>;
  onSelectHit: (id: string) => void;
  onViewAll: () => void;
}) {
  return (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") { opts.setOpen(false); return; }
    if (e.key === "ArrowDown" && opts.hits.length > 0) {
      e.preventDefault();
      opts.setOpen(true);
      opts.setActiveIndex((prev) => (prev + 1) % opts.hits.length);
      return;
    }
    if (e.key === "ArrowUp" && opts.hits.length > 0) {
      e.preventDefault();
      opts.setOpen(true);
      opts.setActiveIndex((prev) => (prev <= 0 ? opts.hits.length - 1 : prev - 1));
      return;
    }
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (opts.open && opts.activeIndex >= 0 && opts.hits[opts.activeIndex]) {
      opts.onSelectHit(opts.hits[opts.activeIndex].id);
      return;
    }
    opts.onViewAll();
  };
}

function useOutsideClose(ref: React.RefObject<HTMLDivElement | null>, onClose: () => void) {
  React.useEffect(() => {
    const onOutside = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [ref, onClose]);
}

export function GlobalStudentSearch() {
  const tShell = useTranslations("shell");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const containerRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const listboxId = React.useId();
  const [query, setQuery] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(-1);
  const { loading, hits, resetHits } = useDebouncedSearch(query, locale);

  useSlashShortcut(inputRef);
  useOutsideClose(containerRef, React.useCallback(() => setOpen(false), []));

  const navigateToStudent = (id: string) => { setOpen(false); router.push(`/students/${id}`); };
  const navigateToAll = () => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setOpen(false);
    router.push(buildStudentsHref({ tab: "all", q: trimmed, page: 1 }));
  };
  const onChange = (val: string) => {
    setQuery(val);
    setActiveIndex(-1);
    if (!val.trim()) { resetHits(); setOpen(false); return; }
    setOpen(true);
  };
  const handleKeyDown = useSearchKeyHandler({ open, activeIndex, hits, setOpen, setActiveIndex, onSelectHit: navigateToStudent, onViewAll: navigateToAll });

  return (
    <div ref={containerRef} className="relative w-full max-w-md">
      <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <input
        ref={inputRef} type="search" role="combobox" aria-controls={listboxId}
        aria-expanded={open && query.trim().length > 0} aria-autocomplete="list"
        aria-label={tShell("searchLabel")} placeholder={tShell("searchPlaceholder")}
        value={query} onChange={(e) => onChange(e.target.value)} onFocus={() => { if (query.trim()) setOpen(true); }} onKeyDown={handleKeyDown}
        className="h-control-md w-full rounded-control border border-border bg-surface-muted ps-9 pe-12 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-ring"
      />
      {query ? (
        <button type="button" aria-label={tShell("searchClear")} onClick={() => onChange("")} className="absolute end-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground">
          <X className="size-3.5" aria-hidden="true" />
        </button>
      ) : (
        <kbd aria-label={tShell("searchShortcutAria")} className="pointer-events-none absolute end-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-xs text-muted-foreground sm:inline-block">/</kbd>
      )}
      {open && query.trim() ? <SearchDropdownPanel id={listboxId} loading={loading} hits={hits} activeIndex={activeIndex} query={query} onSelectHit={navigateToStudent} onViewAll={navigateToAll} /> : null}
    </div>
  );
}
