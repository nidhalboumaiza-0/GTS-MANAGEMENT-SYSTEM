import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { TONE_FILL, type Tone } from "./tone";

/** Full-width band at the top of a panel: its status on one side, its key fact on the other. */
export function StatusBand({
  tone,
  icon: Icon,
  label,
  children,
  className,
}: {
  tone: Tone;
  icon: LucideIcon;
  label: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      data-slot="status-band"
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b px-4 py-3 text-sm sm:px-6",
        TONE_FILL[tone],
        className,
      )}
    >
      <p className="flex items-center gap-2 font-semibold">
        <Icon className="size-5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </p>
      {children}
    </div>
  );
}
