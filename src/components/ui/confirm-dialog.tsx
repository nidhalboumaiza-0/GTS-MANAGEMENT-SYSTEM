"use client";

import * as React from "react";
import { AlertDialog as AlertDialogPrimitive } from "radix-ui";
import { AlertTriangle } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "./button";

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  pending?: boolean;
  onConfirm: () => void | Promise<void>;
}

function ConfirmDialogBody({
  title,
  description,
  destructive,
}: {
  title: string;
  description: string;
  destructive: boolean;
}) {
  return (
    <div className="flex items-start gap-3">
      {destructive ? (
        <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-danger-bg text-danger-fg">
          <AlertTriangle className="size-5" aria-hidden="true" />
        </div>
      ) : null}
      <div className="space-y-1.5">
        <AlertDialogPrimitive.Title className="text-base font-semibold text-foreground">
          {title}
        </AlertDialogPrimitive.Title>
        <AlertDialogPrimitive.Description className="text-sm text-muted-foreground">
          {description}
        </AlertDialogPrimitive.Description>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  destructive = true,
  pending = false,
  onConfirm,
}: ConfirmDialogProps) {
  const tCommon = useTranslations("common");

  return (
    <AlertDialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialogPrimitive.Portal>
        <AlertDialogPrimitive.Overlay className="fixed inset-0 z-overlay bg-scrim" />
        <AlertDialogPrimitive.Content className="fixed inset-x-4 top-1/2 z-modal mx-auto max-w-md -translate-y-1/2 rounded-modal border border-border bg-surface p-6 text-start text-foreground shadow-lg outline-none sm:inset-x-0">
          <ConfirmDialogBody
            title={title}
            description={description}
            destructive={destructive}
          />
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AlertDialogPrimitive.Cancel asChild>
              <Button type="button" variant="outline" disabled={pending}>
                {cancelLabel ?? tCommon("cancel")}
              </Button>
            </AlertDialogPrimitive.Cancel>
            <AlertDialogPrimitive.Action asChild>
              <Button
                type="button"
                variant={destructive ? "destructive" : "default"}
                disabled={pending}
                onClick={onConfirm}
              >
                {confirmLabel ?? tCommon("confirm")}
              </Button>
            </AlertDialogPrimitive.Action>
          </div>
        </AlertDialogPrimitive.Content>
      </AlertDialogPrimitive.Portal>
    </AlertDialogPrimitive.Root>
  );
}
