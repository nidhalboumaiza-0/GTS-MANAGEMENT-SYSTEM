export const CHART_COLOR_VARS = [
  "var(--color-chart-1)",
  "var(--color-chart-2)",
  "var(--color-chart-3)",
  "var(--color-chart-4)",
  "var(--color-chart-5)",
] as const;

export const CHART_SWATCH_CLASSES = [
  "bg-chart-1",
  "bg-chart-2",
  "bg-chart-3",
  "bg-chart-4",
  "bg-chart-5",
] as const;

export interface TrendResult {
  percent: number | null;
  direction: "up" | "down" | "flat";
}

/**
 * Computes period-over-period percentage change rounded to nearest integer.
 * Returns `percent: null` when previous is 0 and current > 0 to avoid dividing by zero.
 */
export function computeTrendPercent(current: number, previous: number): TrendResult {
  if (previous === 0) {
    if (current === 0) return { percent: 0, direction: "flat" };
    return { percent: null, direction: current > 0 ? "up" : "down" };
  }
  const pct = Math.round(((current - previous) / Math.abs(previous)) * 100);
  if (pct === 0) return { percent: 0, direction: "flat" };
  return { percent: pct, direction: pct > 0 ? "up" : "down" };
}

export const HEATMAP_BUCKET_CLASSES = [
  "bg-muted",
  "bg-chart-1/20",
  "bg-chart-1/45",
  "bg-chart-1/75",
  "bg-chart-1",
] as const;

export function computeHeatmapBucket(value: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (value <= 0 || max <= 0) return 0;
  const ratio = value / max;
  if (ratio >= 0.75) return 4;
  if (ratio >= 0.5) return 3;
  if (ratio >= 0.25) return 2;
  return 1;
}

export function getStaggerClass(index: number): string {
  const clamped = Math.max(0, Math.min(5, index));
  return `gts-card-enter gts-stagger-${clamped}`;
}
