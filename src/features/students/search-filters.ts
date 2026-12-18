import type { StudentFileStatus } from "./types";

export const APPLICATION_STATUS_FILTER_OPTIONS = [
  "preparing",
  "submitted",
  "accepted",
  "refused",
  "withdrawn",
] as const;

export type ApplicationStatusFilter = (typeof APPLICATION_STATUS_FILTER_OPTIONS)[number];
export type BooleanFilter = "yes" | "no";

export interface StudentsFilterState {
  tab: "all" | "mine";
  countryCode?: string;
  year?: number;
  month?: number;
  levelCode?: string;
  status?: StudentFileStatus;
  assignedTo?: string;
  universityId?: string;
  fieldId?: string;
  appStatus?: ApplicationStatusFilter;
  owedOnly: boolean;
  hasVisa?: BooleanFilter;
  visaStatus?: StudentFileStatus;
  hasScholarship?: BooleanFilter;
  q?: string;
  page: number;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FILE_STATUSES = new Set<StudentFileStatus>(["open", "completed", "archived"]);
const APP_STATUSES = new Set<string>(APPLICATION_STATUS_FILTER_OPTIONS);

function strParam(val: string | string[] | undefined): string | undefined {
  if (typeof val !== "string") return undefined;
  const trimmed = val.trim();
  return trimmed ? trimmed : undefined;
}

function intRange(val: string | undefined, min: number, max: number): number | undefined {
  if (!val) return undefined;
  const n = Number.parseInt(val, 10);
  return Number.isInteger(n) && n >= min && n <= max ? n : undefined;
}

function uuidParam(val: string | undefined): string | undefined {
  return val && UUID_RE.test(val) ? val : undefined;
}

function yesNoParam(val: string | undefined): BooleanFilter | undefined {
  return val === "yes" || val === "no" ? val : undefined;
}

function statusParam(val: string | undefined): StudentFileStatus | undefined {
  return val && FILE_STATUSES.has(val as StudentFileStatus) ? (val as StudentFileStatus) : undefined;
}

export function parseStudentsSearchParams(
  sp: Record<string, string | string[] | undefined>,
): StudentsFilterState {
  const appRaw = strParam(sp.appStatus);
  const rawPage = intRange(strParam(sp.page), 1, 10000) ?? 1;
  return {
    tab: sp.tab === "mine" ? "mine" : "all",
    countryCode: strParam(sp.country)?.toLowerCase(),
    year: intRange(strParam(sp.year), 2000, 2100),
    month: intRange(strParam(sp.month), 1, 12),
    levelCode: strParam(sp.level)?.toLowerCase(),
    status: statusParam(strParam(sp.status)),
    assignedTo: uuidParam(strParam(sp.assignedTo)),
    universityId: uuidParam(strParam(sp.university)),
    fieldId: uuidParam(strParam(sp.field)),
    appStatus: appRaw && APP_STATUSES.has(appRaw) ? (appRaw as ApplicationStatusFilter) : undefined,
    owedOnly: sp.owed === "1",
    hasVisa: yesNoParam(strParam(sp.hasVisa)),
    visaStatus: statusParam(strParam(sp.visaStatus)),
    hasScholarship: yesNoParam(strParam(sp.hasScholarship)),
    q: strParam(sp.q),
    page: rawPage,
  };
}

export function buildStudentsHref(next: Partial<StudentsFilterState>): string {
  const params = new URLSearchParams();
  const entries: Array<[string, string | undefined]> = [
    ["tab", next.tab === "mine" ? "mine" : undefined],
    ["country", next.countryCode],
    ["year", next.year ? String(next.year) : undefined],
    ["month", next.month ? String(next.month) : undefined],
    ["level", next.levelCode],
    ["status", next.status],
    ["assignedTo", next.assignedTo],
    ["university", next.universityId],
    ["field", next.fieldId],
    ["appStatus", next.appStatus],
    ["owed", next.owedOnly ? "1" : undefined],
    ["hasVisa", next.hasVisa],
    ["visaStatus", next.visaStatus],
    ["hasScholarship", next.hasScholarship],
    ["q", next.q?.trim() || undefined],
    ["page", next.page && next.page > 1 ? String(next.page) : undefined],
  ];
  for (const [key, value] of entries) {
    if (value) params.set(key, value);
  }
  const qs = params.toString();
  return qs ? `/students?${qs}` : "/students";
}

export function hasAdvancedFilters(f: StudentsFilterState): boolean {
  return Boolean(
    f.assignedTo || f.universityId || f.fieldId || f.appStatus ||
      f.owedOnly || f.hasVisa || f.visaStatus || f.hasScholarship,
  );
}

export function hasAnyActiveFilter(f: StudentsFilterState): boolean {
  return Boolean(
    f.countryCode || f.year || f.month || f.levelCode || f.status || f.q || hasAdvancedFilters(f),
  );
}
