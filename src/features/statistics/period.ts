import {
  STATISTICS_INSTITUTION_KINDS,
  STATISTICS_PRESETS,
  STATISTICS_TABS,
  type StatisticsFilterState,
  type StatisticsInstitutionKind,
  type StatisticsPeriodRange,
  type StatisticsPreset,
  type StatisticsTab,
} from "./types";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TAB_SET = new Set<string>(STATISTICS_TABS);
const PRESET_SET = new Set<string>(STATISTICS_PRESETS);
const INST_KIND_SET = new Set<string>(STATISTICS_INSTITUTION_KINDS);

function parseUtcDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1));
}

function formatUtcIso(dt: Date): string {
  return dt.toISOString().slice(0, 10);
}

function addDays(iso: string, delta: number): string {
  const dt = parseUtcDate(iso);
  dt.setUTCDate(dt.getUTCDate() + delta);
  return formatUtcIso(dt);
}

function startOfMonth(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}

function shiftMonthsFirstDay(iso: string, deltaMonths: number): string {
  const dt = parseUtcDate(startOfMonth(iso));
  dt.setUTCMonth(dt.getUTCMonth() + deltaMonths);
  return formatUtcIso(dt);
}

function diffDaysInclusive(start: string, end: string): number {
  const ms = parseUtcDate(end).getTime() - parseUtcDate(start).getTime();
  return Math.max(1, Math.round(ms / 86_400_000) + 1);
}

function resolveStartEnd(preset: StatisticsPreset, customStart: string | undefined, customEnd: string | undefined, todayIso: string) {
  if (preset === "custom" && customStart && customEnd && ISO_DATE_RE.test(customStart) && ISO_DATE_RE.test(customEnd)) {
    const start = customStart <= customEnd ? customStart : customEnd;
    const end = customStart <= customEnd ? customEnd : customStart;
    return { preset: "custom" as const, start, end };
  }
  if (preset === "last_3m") {
    return { preset: "last_3m" as const, start: shiftMonthsFirstDay(todayIso, -2), end: todayIso };
  }
  if (preset === "last_12m") {
    return { preset: "last_12m" as const, start: shiftMonthsFirstDay(todayIso, -11), end: todayIso };
  }
  if (preset === "this_year") {
    return { preset: "this_year" as const, start: `${todayIso.slice(0, 4)}-01-01`, end: todayIso };
  }
  return { preset: "this_month" as const, start: startOfMonth(todayIso), end: todayIso };
}

export function resolveStatisticsPeriod(
  preset: StatisticsPreset,
  customStart: string | undefined,
  customEnd: string | undefined,
  todayIso: string,
): StatisticsPeriodRange {
  const { preset: resolvedPreset, start, end } = resolveStartEnd(preset, customStart, customEnd, todayIso);
  const days = diffDaysInclusive(start, end);
  const prevEnd = addDays(start, -1);
  const prevStart = addDays(prevEnd, -(days - 1));
  return {
    preset: resolvedPreset,
    start,
    end,
    prevStart,
    prevEnd,
    granularity: days <= 95 ? "week" : "month",
  };
}

function parseInstitutionKindParam(raw: string): StatisticsInstitutionKind | undefined {
  if (!raw || raw === "all" || !INST_KIND_SET.has(raw)) return undefined;
  return raw as StatisticsInstitutionKind;
}

export function parseStatisticsSearchParams(
  sp: Record<string, string | string[] | undefined>,
  isAdmin: boolean,
): StatisticsFilterState {
  const str = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");
  const rawTab = str(sp.tab);
  const allowedTab: StatisticsTab = TAB_SET.has(rawTab) && (isAdmin || rawTab !== "team")
    ? (rawTab as StatisticsTab)
    : "overview";
  const rawPreset = str(sp.preset);
  const preset: StatisticsPreset = PRESET_SET.has(rawPreset) ? (rawPreset as StatisticsPreset) : "this_month";
  const assignedRaw = str(sp.assignedTo);

  return {
    tab: allowedTab,
    preset,
    start: ISO_DATE_RE.test(str(sp.start)) ? str(sp.start) : undefined,
    end: ISO_DATE_RE.test(str(sp.end)) ? str(sp.end) : undefined,
    compare: str(sp.compare) === "1",
    countryCode: str(sp.country).toLowerCase() || undefined,
    levelCode: str(sp.level).toLowerCase() || undefined,
    assignedTo: isAdmin && UUID_RE.test(assignedRaw) ? assignedRaw : undefined,
    institutionKind: parseInstitutionKindParam(str(sp.kind)),
  };
}

function mergeFilterState(next: Partial<StatisticsFilterState>, base?: StatisticsFilterState): StatisticsFilterState {
  const merged: StatisticsFilterState = {
    tab: "overview",
    preset: "this_month",
    compare: false,
    ...base,
    ...next,
  };
  return merged;
}

export function buildStatisticsHref(next: Partial<StatisticsFilterState>, base?: StatisticsFilterState): string {
  const merged = mergeFilterState(next, base);
  const entries: Array<[string, string | undefined]> = [
    ["tab", merged.tab === "overview" ? undefined : merged.tab],
    ["preset", merged.preset === "this_month" ? undefined : merged.preset],
    ["start", merged.preset === "custom" ? merged.start : undefined],
    ["end", merged.preset === "custom" ? merged.end : undefined],
    ["compare", merged.compare ? "1" : undefined],
    ["country", merged.countryCode],
    ["level", merged.levelCode],
    ["assignedTo", merged.assignedTo],
    ["kind", merged.institutionKind && merged.institutionKind !== "all" ? merged.institutionKind : undefined],
  ];
  const params = new URLSearchParams();
  for (const [k, v] of entries) {
    if (v) params.set(k, v);
  }
  const qs = params.toString();
  return qs ? `/statistics?${qs}` : "/statistics";
}

export function computeFunnelStepRates(counts: {
  registered: number;
  file_complete: number;
  applied: number;
  accepted: number;
  visa_obtained: number;
}) {
  const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : null);
  return {
    registeredPct: null,
    fileCompletePct: pct(counts.file_complete, counts.registered),
    appliedPct: pct(counts.applied, counts.file_complete),
    acceptedPct: pct(counts.accepted, counts.applied),
    visaObtainedPct: pct(counts.visa_obtained, counts.accepted),
  };
}

export function classifyAgeingBucket(days: number): "0_30" | "31_60" | "61_90" | "90_plus" {
  if (days <= 30) return "0_30";
  if (days <= 60) return "31_60";
  if (days <= 90) return "61_90";
  return "90_plus";
}
