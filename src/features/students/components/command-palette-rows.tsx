"use client";

import * as React from "react";
import { Briefcase, Building2, Clock, Compass, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { StudentAvatar } from "@/components/ui/avatar";
import { FileStatusBadge } from "@/components/ui/badge";
import { CountryFlag } from "@/components/ui/country-flag";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { GlobalSearchUniversityHit } from "../search-actions";
import type { GlobalSearchStudentHit } from "../types";
import { HighlightMatch, type PaletteFlatAction, type PalettePageItem } from "./command-palette-helpers";

function GroupHeader({ title }: { title: string }) {
  return <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>;
}

function StudentPaletteRow({
  hit,
  query,
  active,
  onSelect,
}: {
  hit: GlobalSearchStudentHit;
  query: string;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      onClick={onSelect}
      className={cn("flex w-full items-center justify-between gap-3 rounded-control px-3 py-2 text-start text-sm transition-colors duration-fast", active ? "bg-muted" : "hover:bg-muted/70")}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <StudentAvatar name={hit.fullName} photoUrl={hit.photoUrl} seed={hit.id} size="md" />
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate font-medium text-foreground"><HighlightMatch text={hit.fullName} query={query} /></span>
            {hit.nameAr ? <span className="truncate text-xs text-muted-foreground" dir="rtl"><HighlightMatch text={hit.nameAr} query={query} /></span> : null}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <CountryFlag code={hit.countryCode} size="sm" />
            <span>{hit.countryName}</span>
            <span>·</span>
            <span>{hit.levelName}</span>
            {hit.maskedPassport ? <><span aria-hidden="true">·</span><span className="font-mono" dir="ltr">{hit.maskedPassport}</span></> : null}
          </div>
        </div>
      </div>
      <FileStatusBadge status={hit.status} />
    </button>
  );
}

function UniversityPaletteRow({
  hit,
  query,
  active,
  isTrainingCentre,
  onSelect,
}: {
  hit: GlobalSearchUniversityHit;
  query: string;
  active: boolean;
  isTrainingCentre?: boolean;
  onSelect: () => void;
}) {
  const Icon = isTrainingCentre ? Briefcase : Building2;
  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      onClick={onSelect}
      className={cn("flex w-full items-center justify-between gap-3 rounded-control px-3 py-2 text-start text-sm transition-colors duration-fast", active ? "bg-muted" : "hover:bg-muted/70")}
    >
      <span className="inline-flex min-w-0 items-center gap-2.5">
        <CountryFlag code={hit.countryCode} size="sm" />
        <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span dir="auto" className="truncate font-medium text-foreground"><HighlightMatch text={hit.name} query={query} /></span>
      </span>
      {hit.city ? <span className="shrink-0 text-xs text-muted-foreground">{hit.city}</span> : null}
    </button>
  );
}

function SimpleActionRow({
  icon,
  label,
  active,
  onSelect,
}: {
  icon: React.ReactNode;
  label: React.ReactNode;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      onClick={onSelect}
      className={cn("flex w-full items-center gap-2.5 rounded-control px-3 py-2 text-start text-sm transition-colors duration-fast", active ? "bg-muted" : "hover:bg-muted/70")}
    >
      {icon}
      <span className="truncate font-medium text-foreground">{label}</span>
    </button>
  );
}

function RecentSections({
  recentQueries,
  recentStudents,
  isActive,
  onActivate,
}: {
  recentQueries: string[];
  recentStudents: GlobalSearchStudentHit[];
  isActive: (kind: PaletteFlatAction["kind"], id: string) => boolean;
  onActivate: (item: PaletteFlatAction) => void;
}) {
  const t = useTranslations("shell.palette");
  return (
    <>
      {recentQueries.length > 0 ? (
        <><GroupHeader title={t("recentSearches")} />{recentQueries.map((rq) => <SimpleActionRow key={rq} icon={<Clock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />} label={rq} active={isActive("recentQuery", rq)} onSelect={() => onActivate({ kind: "recentQuery", id: rq, query: rq })} />)}</>
      ) : null}
      {recentStudents.length > 0 ? (
        <><GroupHeader title={t("recentStudents")} />{recentStudents.map((s) => <StudentPaletteRow key={s.id} hit={s} query="" active={isActive("student", s.id)} onSelect={() => onActivate({ kind: "student", id: s.id, hit: s })} />)}</>
      ) : null}
    </>
  );
}

export function PaletteResultsList(p: {
  query: string;
  loading: boolean;
  flatItems: PaletteFlatAction[];
  activeIndex: number;
  recentQueries: string[];
  recentStudents: GlobalSearchStudentHit[];
  students: GlobalSearchStudentHit[];
  universities: GlobalSearchUniversityHit[];
  trainingCentres: GlobalSearchUniversityHit[];
  pages: PalettePageItem[];
  onActivate: (item: PaletteFlatAction) => void;
}) {
  const t = useTranslations("shell.palette");
  const idxMap = new Map(p.flatItems.map((item, idx) => [`${item.kind}:${item.id}`, idx]));
  const isActive = (kind: PaletteFlatAction["kind"], id: string) => idxMap.get(`${kind}:${id}`) === p.activeIndex;
  const trimmed = p.query.trim();

  if (p.loading && trimmed) {
    return (
      <div className="space-y-2 p-3" aria-busy="true">
        <Skeleton className="h-10 w-full rounded-control" />
        <Skeleton className="h-10 w-full rounded-control" />
        <Skeleton className="h-10 w-3/4 rounded-control" />
      </div>
    );
  }
  if (p.flatItems.length === 0) {
    return <p className="px-4 py-8 text-center text-sm text-muted-foreground">{t("empty")}</p>;
  }

  return (
    <div className="space-y-1 p-2">
      {!trimmed ? <RecentSections recentQueries={p.recentQueries} recentStudents={p.recentStudents} isActive={isActive} onActivate={p.onActivate} /> : null}
      {trimmed && p.students.length > 0 ? (
        <><GroupHeader title={t("studentsGroup")} />{p.students.map((s) => <StudentPaletteRow key={s.id} hit={s} query={p.query} active={isActive("student", s.id)} onSelect={() => p.onActivate({ kind: "student", id: s.id, hit: s })} />)}</>
      ) : null}
      {p.universities.length > 0 ? (
        <><GroupHeader title={t("universitiesGroup")} />{p.universities.map((u) => <UniversityPaletteRow key={u.id} hit={u} query={p.query} active={isActive("university", u.id)} onSelect={() => p.onActivate({ kind: "university", id: u.id, hit: u })} />)}</>
      ) : null}
      {p.trainingCentres.length > 0 ? (
        <><GroupHeader title={t("trainingCentresGroup")} />{p.trainingCentres.map((c) => <UniversityPaletteRow key={c.id} hit={c} query={p.query} active={isActive("trainingCentre", c.id)} isTrainingCentre onSelect={() => p.onActivate({ kind: "trainingCentre", id: c.id, hit: c })} />)}</>
      ) : null}
      {p.pages.length > 0 ? (
        <><GroupHeader title={t("pagesGroup")} />{p.pages.map((pg) => <SimpleActionRow key={pg.id} icon={<Compass className="size-4 shrink-0 text-primary" aria-hidden="true" />} label={<HighlightMatch text={pg.label} query={p.query} />} active={isActive("page", pg.id)} onSelect={() => p.onActivate({ kind: "page", id: pg.id, page: pg })} />)}</>
      ) : null}
      {trimmed && p.students.length > 0 ? (
        <SimpleActionRow icon={<Search className="size-4 shrink-0 text-primary" aria-hidden="true" />} label={t("viewAllStudents")} active={isActive("viewAll", "all")} onSelect={() => p.onActivate({ kind: "viewAll", id: "all", query: trimmed })} />
      ) : null}
    </div>
  );
}
