import * as React from "react";
import { cn } from "@/lib/utils";

interface ProgressBarProps {
  value: number;
  max?: number;
  label?: string;
  showValue?: boolean;
  tone?: "primary" | "success" | "warning";
  className?: string;
}

export function ProgressBar({
  value,
  max = 100,
  label,
  showValue = true,
  tone = "primary",
  className,
}: ProgressBarProps) {
  const safeMax = max > 0 ? max : 100;
  const clampedValue = Math.min(Math.max(value, 0), safeMax);
  const percent = Math.round((clampedValue / safeMax) * 100);

  const fillClass =
    tone === "success"
      ? "fill-success"
      : tone === "warning"
        ? "fill-warning"
        : "fill-primary";

  return (
    <div className={cn("flex w-full flex-col gap-1.5", className)}>
      {label || showValue ? (
        <div className="flex items-center justify-between gap-2 text-xs">
          {label ? (
            <span className="font-medium text-foreground">{label}</span>
          ) : (
            <span />
          )}
          {showValue ? (
            <span className="font-medium tabular-nums text-muted-foreground">
              {clampedValue}/{safeMax} ({percent}%)
            </span>
          ) : null}
        </div>
      ) : null}
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={clampedValue}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        className="h-progress w-full overflow-hidden rounded-badge bg-muted"
      >
        <svg
          aria-hidden="true"
          className="block h-full w-full rtl:-scale-x-100"
          preserveAspectRatio="none"
        >
          <rect
            x="0"
            y="0"
            height="100%"
            width={`${percent}%`}
            className={cn(
              "transition-[width] duration-normal ease-out",
              fillClass,
            )}
          />
        </svg>
      </div>
    </div>
  );
}
