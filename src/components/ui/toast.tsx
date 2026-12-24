"use client";

import * as React from "react";
import { Toast as ToastPrimitive } from "radix-ui";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

export type ToastTone = "info" | "success" | "warning" | "danger";

export interface ToastInput {
  title: string;
  description?: string;
  tone?: ToastTone;
  durationMs?: number;
  /** One quick reaction such as "Undo"; the toast closes after it. */
  action?: { label: string; onClick: () => void };
}

interface ToastItem extends ToastInput {
  id: string;
  tone: ToastTone;
  open: boolean;
}

interface ToastContextValue {
  toast: (input: ToastInput) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

export function useToast() {
  const ctx = React.useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within AppToastProvider");
  }
  return ctx;
}

const toneStyles: Record<
  ToastTone,
  { container: string; iconClass: string; icon: LucideIcon }
> = {
  info: {
    container: "border-info-border bg-surface text-foreground",
    iconClass: "text-info-fg",
    icon: Info,
  },
  success: {
    container: "border-success-border bg-surface text-foreground",
    iconClass: "text-success-fg",
    icon: CheckCircle2,
  },
  warning: {
    container: "border-warning-border bg-surface text-foreground",
    iconClass: "text-warning-fg",
    icon: AlertTriangle,
  },
  danger: {
    container: "border-danger-border bg-surface text-foreground",
    iconClass: "text-danger-fg",
    icon: XCircle,
  },
};

function ToastActionLink({ label, onClick }: NonNullable<ToastInput["action"]>) {
  return (
    <ToastPrimitive.Action
      altText={label}
      onClick={onClick}
      className="inline-flex min-h-touch items-center rounded-sm text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-control-sm"
    >
      {label}
    </ToastPrimitive.Action>
  );
}

function ToastItemCard({
  item,
  closeLabel,
  onDismiss,
}: {
  item: ToastItem;
  closeLabel: string;
  onDismiss: () => void;
}) {
  const style = toneStyles[item.tone];
  const Icon = style.icon;

  return (
    <ToastPrimitive.Root
      open={item.open}
      duration={item.durationMs ?? 4500}
      onOpenChange={(open) => {
        if (!open) onDismiss();
      }}
      className={cn(
        "relative flex w-full items-start gap-3 rounded-card border p-4 pe-11 text-start shadow-lg",
        style.container,
      )}
    >
      <Icon
        className={cn("mt-0.5 size-5 shrink-0", style.iconClass)}
        aria-hidden="true"
      />
      <div className="space-y-1">
        <ToastPrimitive.Title className="text-sm font-semibold text-foreground">
          {item.title}
        </ToastPrimitive.Title>
        {item.description ? (
          <ToastPrimitive.Description className="text-xs text-muted-foreground">
            {item.description}
          </ToastPrimitive.Description>
        ) : null}
        {item.action ? <ToastActionLink {...item.action} /> : null}
      </div>
      <ToastPrimitive.Close
        aria-label={closeLabel}
        className="absolute end-2 top-2 flex min-h-touch min-w-touch items-center justify-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-control-sm sm:min-w-control-sm"
      >
        <X className="size-4" aria-hidden="true" />
      </ToastPrimitive.Close>
    </ToastPrimitive.Root>
  );
}

export function AppToastProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const tCommon = useTranslations("common");
  const [items, setItems] = React.useState<ToastItem[]>([]);

  const toast = React.useCallback((input: ToastInput) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setItems((prev) => [
      ...prev.slice(-4),
      { ...input, id, tone: input.tone ?? "info", open: true },
    ]);
  }, []);

  const dismiss = (id: string) =>
    setItems((prev) => prev.filter((item) => item.id !== id));

  return (
    <ToastContext.Provider value={{ toast }}>
      <ToastPrimitive.Provider swipeDirection="right">
        {children}
        {items.map((item) => (
          <ToastItemCard
            key={item.id}
            item={item}
            closeLabel={tCommon("close")}
            onDismiss={() => dismiss(item.id)}
          />
        ))}
        <ToastPrimitive.Viewport className="fixed inset-x-4 bottom-4 z-toast flex flex-col gap-2 outline-none sm:inset-x-auto sm:end-4 sm:w-toast" />
      </ToastPrimitive.Provider>
    </ToastContext.Provider>
  );
}
