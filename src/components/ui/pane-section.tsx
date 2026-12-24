import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** One titled part of a panel; parts are separated by a line, never by nested cards. */
export function PaneSection({
  icon: Icon,
  title,
  aside,
  as: Heading = "h5",
  className,
  children,
}: {
  icon: LucideIcon;
  title: string;
  aside?: React.ReactNode;
  /** Heading level, so that the page outline has no gap. */
  as?: "h3" | "h4" | "h5";
  className?: string;
  children: React.ReactNode;
}) {
  const id = React.useId();
  return (
    <section aria-labelledby={id} className={cn("space-y-3 border-t border-border px-4 py-5 sm:px-6", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading id={id} className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>{title}</span>
        </Heading>
        {aside}
      </div>
      {children}
    </section>
  );
}
