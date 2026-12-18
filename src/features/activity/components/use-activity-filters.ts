"use client";

import { usePathname, useRouter } from "@/i18n/navigation";
import type { ActivityFilterState } from "./activity-filters-bar";

export function buildFilterUrl(
  targetPath: string,
  next: ActivityFilterState,
  preservedParams?: Record<string, string>,
): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(preservedParams ?? {})) {
    if (v) params.set(k, v);
  }
  const optionalPairs: Array<[string, string | undefined]> = [
    ["actorId", next.actorId === "all" ? undefined : next.actorId],
    ["action", next.action === "all" ? undefined : next.action],
    ["studentId", next.studentId === "all" ? undefined : next.studentId],
    ["from", next.fromDate],
    ["to", next.toDate],
  ];
  for (const [k, v] of optionalPairs) {
    if (v) params.set(k, v);
  }
  const qs = params.toString();
  return qs ? `${targetPath}?${qs}` : targetPath;
}

export function useActivityFilterState(
  basePath: string | undefined,
  currentFilters: ActivityFilterState,
  preservedParams?: Record<string, string>,
  showEmployeeFilter = false,
) {
  const router = useRouter();
  const pathname = usePathname();
  const targetPath = basePath ?? pathname;

  function updateFilter(patch: Partial<ActivityFilterState>) {
    router.replace(buildFilterUrl(targetPath, { ...currentFilters, ...patch }, preservedParams), {
      scroll: false,
    });
  }

  function clearFilters() {
    updateFilter({
      ...(showEmployeeFilter ? { actorId: "" } : {}),
      action: "all",
      studentId: "",
      fromDate: "",
      toDate: "",
    });
  }

  const activeValues = [
    showEmployeeFilter && currentFilters.actorId !== "all" ? currentFilters.actorId : "",
    currentFilters.action !== "all" ? currentFilters.action : "",
    currentFilters.studentId !== "all" ? currentFilters.studentId : "",
    currentFilters.fromDate,
    currentFilters.toDate,
  ];
  const hasActiveFilters = activeValues.some(Boolean);

  return { updateFilter, clearFilters, hasActiveFilters };
}
