"use client";

import * as React from "react";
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

export interface PreviewTarget {
  signedUrl: string;
  mimeType: string;
  fileName: string;
}

function RejectReasonTextarea({
  reason,
  hasError,
  onChange,
}: {
  reason: string;
  hasError: boolean;
  onChange: (value: string) => void;
}) {
  const t = useTranslations("documents");
  return (
    <div className="space-y-1.5">
      <label htmlFor="reject-reason-input" className="text-sm font-medium text-foreground">
        {t("dialogs.reject.reasonLabel")}
      </label>
      <textarea
        id="reject-reason-input"
        rows={3}
        value={reason}
        onChange={(e) => onChange(e.target.value)}
        placeholder={t("dialogs.reject.reasonPlaceholder")}
        aria-invalid={hasError}
        className="w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      {hasError ? (
        <p role="alert" className="text-xs font-medium text-danger-fg">
          {t("errors.rejectionReasonRequired")}
        </p>
      ) : null}
    </div>
  );
}

function RejectVisibilityCheckbox({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  const t = useTranslations("documents");
  return (
    <div className="space-y-1 rounded-control border border-border bg-surface-subtle/60 p-3">
      <label htmlFor="reject-visible-student" className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground">
        <input
          id="reject-visible-student"
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="size-4 shrink-0 rounded border-border accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <span>{t("dialogs.reject.visibleToStudentLabel")}</span>
      </label>
      <p className="ps-6 text-xs text-muted-foreground">{t("dialogs.reject.visibleToStudentHint")}</p>
    </div>
  );
}

function RejectDocumentForm({
  pending,
  onCancel,
  onConfirm,
}: {
  pending: boolean;
  onCancel: () => void;
  onConfirm: (reason: string, visibleToStudent: boolean) => void | Promise<void>;
}) {
  const t = useTranslations("documents");
  const tCommon = useTranslations("common");
  const [reason, setReason] = React.useState("");
  const [visibleToStudent, setVisibleToStudent] = React.useState(true);
  const [validationError, setValidationError] = React.useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) {
      setValidationError(true);
      return;
    }
    setValidationError(false);
    void onConfirm(trimmed, visibleToStudent);
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-3">
      <RejectReasonTextarea
        reason={reason}
        hasError={validationError}
        onChange={(val) => {
          setReason(val);
          if (validationError && val.trim()) setValidationError(false);
        }}
      />
      <RejectVisibilityCheckbox checked={visibleToStudent} onChange={setVisibleToStudent} />
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
          {tCommon("cancel")}
        </Button>
        <Button type="submit" variant="destructive" disabled={pending}>
          {pending ? t("dialogs.reject.submitting") : t("dialogs.reject.confirm")}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function RejectDocumentDialog({
  open,
  documentName,
  pending,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  documentName: string;
  pending: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string, visibleToStudent: boolean) => void | Promise<void>;
}) {
  const t = useTranslations("documents");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("dialogs.reject.title", { name: documentName })}</DialogTitle>
          <DialogDescription>{t("dialogs.reject.description")}</DialogDescription>
        </DialogHeader>
        {open ? (
          <RejectDocumentForm
            key={documentName}
            pending={pending}
            onCancel={() => onOpenChange(false)}
            onConfirm={onConfirm}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function PreviewMediaFrame({ preview }: { preview: PreviewTarget }) {
  const isPdf = preview.mimeType === "application/pdf";
  return (
    <div className="mt-4 overflow-hidden rounded-control border border-border bg-muted/30">
      {isPdf ? (
        <iframe src={preview.signedUrl} title={preview.fileName} className="h-96 w-full bg-surface" />
      ) : (
        <div className="flex items-center justify-center p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={preview.signedUrl}
            alt={preview.fileName}
            className="max-h-96 w-auto rounded-control object-contain"
          />
        </div>
      )}
    </div>
  );
}

export function FilePreviewDialog({
  preview,
  onClose,
}: {
  preview: PreviewTarget | null;
  onClose: () => void;
}) {
  const t = useTranslations("documents");
  const tCommon = useTranslations("common");

  return (
    <Dialog open={preview !== null} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{preview?.fileName ?? t("dialogs.preview.title")}</DialogTitle>
          <DialogDescription>{t("dialogs.preview.description")}</DialogDescription>
        </DialogHeader>
        {preview ? <PreviewMediaFrame preview={preview} /> : null}
        <DialogFooter>
          {preview ? (
            <Button asChild variant="outline">
              <a href={preview.signedUrl} target="_blank" rel="noopener noreferrer">
                {t("actions.openInNewTab")}
              </a>
            </Button>
          ) : null}
          <Button type="button" onClick={onClose}>
            {tCommon("close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
