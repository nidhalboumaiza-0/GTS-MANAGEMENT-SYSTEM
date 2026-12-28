"use client";

import * as React from "react";
import { Minimize2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const RADIUS = 9;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function RingSvg({ pct }: { pct: number }) {
  const offset = CIRCUMFERENCE - (pct / 100) * CIRCUMFERENCE;
  const strokeTone = pct >= 85 ? "stroke-danger" : pct >= 65 ? "stroke-warning" : "stroke-primary";
  return (
    <svg className="size-4 shrink-0 -rotate-90" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r={RADIUS} fill="none" strokeWidth="2.5" className="stroke-border" />
      <circle cx="12" cy="12" r={RADIUS} fill="none" strokeWidth="2.5" strokeDasharray={CIRCUMFERENCE} strokeDashoffset={offset} strokeLinecap="round" className={strokeTone} />
    </svg>
  );
}

/**
 * Compact ring meter showing current memory usage, manual "Compact now",
 * and a subtle fold pulse respecting `prefers-reduced-motion`.
 */
export function ContextRingMeter(p: {
  usedTokens: number;
  limitTokens: number;
  compacting: boolean;
  justFolded: boolean;
  disabled?: boolean;
  compact?: boolean;
  onCompact: () => void;
}) {
  const t = useTranslations("assistant.compaction");
  const pct = Math.min(100, Math.round((Math.max(0, p.usedTokens) / Math.max(1, p.limitTokens)) * 100));
  const actionLabel = p.compacting ? t("compacting") : t("compactNow");

  return (
    <div
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full text-xs text-muted-foreground transition-colors duration-fast",
        p.compact ? "px-1.5 py-0.5" : "border border-border bg-surface-subtle px-2.5 py-1",
        (p.compacting || p.justFolded) && "text-primary motion-safe:animate-pulse",
      )}
      aria-live="polite"
      title={t("meterLabel", { percent: pct })}
    >
      <RingSvg pct={pct} />
      <span className={cn("tabular-nums", p.compact && "hidden sm:inline")}>{p.compact ? `${pct}%` : t("meterLabel", { percent: pct })}</span>
      <Button type="button" size="sm" variant="ghost" disabled={p.disabled || p.compacting} onClick={p.onCompact} aria-label={actionLabel} className={cn("rounded-full text-xs text-muted-foreground hover:text-foreground", p.compact ? "h-7 px-2" : "h-6 px-2")}>
        <Minimize2 className="size-3.5" aria-hidden="true" />
        <span className={cn(p.compact && "hidden md:inline")}>{actionLabel}</span>
      </Button>
    </div>
  );
}
