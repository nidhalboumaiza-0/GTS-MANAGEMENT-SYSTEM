"use client";

import * as React from "react";
import { Check, Copy, KeyRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface TemporaryPasswordReveal {
  password: string;
  targetName: string;
  targetEmail?: string;
  mode: "created" | "reset";
}

function TemporaryPasswordContent({
  reveal,
  onClose,
}: {
  reveal: TemporaryPasswordReveal;
  onClose: () => void;
}) {
  const t = useTranslations("staff");
  const tCommon = useTranslations("common");
  const [copied, setCopied] = React.useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(reveal.password);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <KeyRound className="size-5 text-primary" aria-hidden="true" />
          <span>
            {reveal.mode === "created"
              ? t("dialogs.tempPassword.createdTitle")
              : t("dialogs.tempPassword.resetTitle")}
          </span>
        </DialogTitle>
        <DialogDescription>
          {t("dialogs.tempPassword.description", { name: reveal.targetName })}
        </DialogDescription>
      </DialogHeader>

      <div className="mt-4 space-y-3">
        {reveal.targetEmail ? (
          <div className="rounded-control border border-border bg-muted/40 px-3 py-2 text-sm">
            <span className="text-muted-foreground">{t("fields.email")}: </span>
            <span dir="ltr" className="font-medium text-foreground">
              {reveal.targetEmail}
            </span>
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-2 rounded-control border border-warning-border bg-warning-bg px-3 py-2.5">
          <code
            dir="ltr"
            data-testid="temporary-password-value"
            className="font-mono text-sm font-semibold text-foreground select-all"
          >
            {reveal.password}
          </code>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleCopy}
          >
            {copied ? (
              <>
                <Check className="size-4 text-success-fg" aria-hidden="true" />
                <span>{t("dialogs.tempPassword.copied")}</span>
              </>
            ) : (
              <>
                <Copy className="size-4" aria-hidden="true" />
                <span>{t("dialogs.tempPassword.copy")}</span>
              </>
            )}
          </Button>
        </div>

        <p className="text-xs font-medium text-warning-fg">
          {t("dialogs.tempPassword.onceNotice")}
        </p>
      </div>

      <DialogFooter>
        <Button type="button" onClick={onClose}>
          {tCommon("close")}
        </Button>
      </DialogFooter>
    </>
  );
}

export function TemporaryPasswordDialog({
  reveal,
  onClose,
}: {
  reveal: TemporaryPasswordReveal | null;
  onClose: () => void;
}) {
  if (!reveal) return null;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <TemporaryPasswordContent
          key={reveal.password}
          reveal={reveal}
          onClose={onClose}
        />
      </DialogContent>
    </Dialog>
  );
}
