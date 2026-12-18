import { describe, expect, it } from "vitest";
import {
  buildStatisticsHref,
  classifyAgeingBucket,
  computeFunnelStepRates,
  parseStatisticsSearchParams,
  resolveStatisticsPeriod,
} from "@/features/statistics/period";

describe("Module 10B: statistics periods, ageing buckets, and funnel rates", () => {
  it("computes period ranges and exact equal-length previous periods", () => {
    const thisMonth = resolveStatisticsPeriod("this_month", undefined, undefined, "2026-12-18");
    expect(thisMonth).toEqual({
      preset: "this_month",
      start: "2026-12-01",
      end: "2026-12-18",
      prevStart: "2026-11-13",
      prevEnd: "2026-11-30",
      granularity: "week",
    });

    const last12 = resolveStatisticsPeriod("last_12m", undefined, undefined, "2026-12-18");
    expect(last12.start).toBe("2026-01-01");
    expect(last12.end).toBe("2026-12-18");
    expect(last12.granularity).toBe("month");

    const custom = resolveStatisticsPeriod("custom", "2026-10-10", "2026-10-01", "2026-12-18");
    expect(custom.start).toBe("2026-10-01");
    expect(custom.end).toBe("2026-10-10");
    expect(custom.prevStart).toBe("2026-09-21");
    expect(custom.prevEnd).toBe("2026-09-30");
  });

  it("blocks non-admin access to team tab and employee filter while persisting URL params", () => {
    const empFilters = parseStatisticsSearchParams({ tab: "team", preset: "last_3m", compare: "1", assignedTo: "11111111-1111-1111-1111-111111111111" }, false);
    expect(empFilters.tab).toBe("overview");
    expect(empFilters.assignedTo).toBeUndefined();
    expect(empFilters.compare).toBe(true);

    const href = buildStatisticsHref({ tab: "finance", countryCode: "fr" }, empFilters);
    expect(href).toBe("/statistics?tab=finance&preset=last_3m&compare=1&country=fr");
  });

  it("computes funnel step conversion percentages and ageing buckets", () => {
    expect(
      computeFunnelStepRates({
        registered: 20,
        file_complete: 10,
        applied: 8,
        accepted: 4,
        visa_obtained: 2,
      }),
    ).toEqual({
      registeredPct: null,
      fileCompletePct: 50,
      appliedPct: 80,
      acceptedPct: 50,
      visaObtainedPct: 50,
    });

    expect(classifyAgeingBucket(0)).toBe("0_30");
    expect(classifyAgeingBucket(30)).toBe("0_30");
    expect(classifyAgeingBucket(31)).toBe("31_60");
    expect(classifyAgeingBucket(60)).toBe("31_60");
    expect(classifyAgeingBucket(61)).toBe("61_90");
    expect(classifyAgeingBucket(90)).toBe("61_90");
    expect(classifyAgeingBucket(91)).toBe("90_plus");
  });
});
