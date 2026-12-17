import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Illustration-ready mount slot for Storyset SVGs (renders nothing until an illustration
 * node is supplied, avoiding empty placeholder boxes in production).
 */
export function IllustrationSlot({
  name,
  illustration,
  className,
}: {
  name: string;
  illustration?: React.ReactNode;
  className?: string;
}) {
  if (!illustration) {
    return (
      <div
        data-slot="illustration-slot"
        data-illustration={name}
        aria-hidden="true"
        className="hidden"
      />
    );
  }

  return (
    <div
      data-slot="illustration-slot"
      data-illustration={name}
      className={cn("flex items-center justify-center", className)}
    >
      {illustration}
    </div>
  );
}
