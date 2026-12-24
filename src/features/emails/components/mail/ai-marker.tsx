import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

/** Says "this comes from the AI" without competing with the statuses around it. */
export function AiMarker({ label, className }: { label: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-medium text-muted-foreground", className)}>
      <Sparkles className="size-3 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
