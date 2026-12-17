import * as React from "react";
import { Inbox } from "lucide-react";
import { cn } from "@/lib/utils";
import { IllustrationSlot } from "./illustration-slot";

interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  illustration?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon,
  illustration,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-card border border-dashed border-border-strong bg-surface p-8 text-center",
        className,
      )}
    >
      <IllustrationSlot name="empty-state" illustration={illustration} />
      {!illustration ? (
        <div className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
          {icon ?? <Inbox className="size-5" aria-hidden="true" />}
        </div>
      ) : null}
      <div className="max-w-sm space-y-1">
        <h4 className="text-sm font-semibold text-foreground">{title}</h4>
        {description ? (
          <p className="text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}
