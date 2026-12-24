"use client";

import * as React from "react";
import { Minimize2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const RADIUS = 10;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * B5: Compact ring meter near chat input showing current memory usage, manual "Compact now",
 * and a 1s glowing fold pulse respecting `prefers-reduced-motion`.
 */
export function ContextRingMeter(p: {
  usedTokens: number;
  limitTokens: number;
  compacting: boolean;
  justFolded: boolean;
  disabled?: boolean;
  onCompact: () => void;
}) {
  const t = useTranslations("assistant.compaction");
  const safeLimit = Math.max(1, p.limitTokens);
  const pct = Math.min(100, Math.round((Math.max(0, p.usedTokens) / safeLimit) * 100));
  const offset = CIRCUMFERENCE - (pct / 100) * CIRCUMFERENCE;
  const strokeTone = pct >= 85 ? "stroke-danger" : pct >= 65 ? "stroke-warning" : "stroke-primary";

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2 rounded-control border border-border bg-surface-subtle px-2.5 py-1 text-xs text-muted-foreground transition-colors duration-fast",
        (p.compacting || p.justFolded) && "border-primary-border bg-primary-subtle text-primary motion-safe:animate-pulse",
      )}
      aria-live="polite"
    >
      <svg className="size-6 shrink-0 -rotate-90" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r={RADIUS} fill="none" strokeWidth="2.5" className="stroke-border" />
        <circle cx="12" cy="12" r={RADIUS} fill="none" strokeWidth="2.5" strokeDasharray={CIRCUMFERENCE} strokeDashoffset={offset} strokeLinecap="round" className={strokeTone} />
      </svg>
      <span className="tabular-nums">{t("meterLabel", { percent: pct })}</span>
      <Button type="button" size="sm" variant="ghost" disabled={p.disabled || p.compacting} onClick={p.onCompact} className="h-6 px-2 text-xs">
        <Minimize2 className="size-3" aria-hidden="true" />
        <span>{p.compacting ? t("compacting") : t("compactNow")}</span>
      </Button>
    </div>
  );
}
