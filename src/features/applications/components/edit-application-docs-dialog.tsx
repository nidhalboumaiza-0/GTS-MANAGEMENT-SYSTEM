"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { updateApplicationDocumentsAction } from "../actions";
import type { ApplicationListItem, StudentApplicationDocOption } from "../types";

export function ApplicationDocumentsCheckboxGrid({
  documentOptions,
  selectedIds,
  onToggle,
}: {
  documentOptions: StudentApplicationDocOption[];
  selectedIds: string[];
  onToggle: (id: string) => void;
}) {
  const selectedSet = new Set(selectedIds);
  return (
    <div className="grid max-h-48 grid-cols-1 gap-1.5 overflow-y-auto rounded-control border border-border bg-muted/20 p-2.5 sm:grid-cols-2">
      {documentOptions.map((doc) => (
        <label
          key={doc.documentTypeId}
          className="inline-flex min-h-touch cursor-pointer items-center gap-2 rounded-sm px-1.5 text-sm text-foreground hover:bg-muted/50 sm:min-h-0"
        >
          <input
            type="checkbox"
            checked={selectedSet.has(doc.documentTypeId)}
            onChange={() => onToggle(doc.documentTypeId)}
            className="size-4 accent-primary"
          />
          <span className="truncate">{doc.name}</span>
        </label>
      ))}
    </div>
  );
}

function EditDocumentsFormBody({ app, documentOptions, onClose }: { app: ApplicationListItem; documentOptions: StudentApplicationDocOption[]; onClose: () => void }) {
  const t = useTranslations("applications");
  const tCommon = useTranslations("common");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [selectedIds, setSelectedIds] = React.useState<string[]>(() => app.documents.map((d) => d.documentTypeId));
  const [pending, setPending] = React.useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    const res = await updateApplicationDocumentsAction({ applicationId: app.id, documentTypeIds: selectedIds, locale });
    setPending(false);
    if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    toast({ title: t("toasts.documentsUpdated"), tone: "success" });
    onClose();
    router.refresh();
  }

  return (
    <form onSubmit={(e) => void handleSave(e)} className="mt-4 space-y-4">
      <ApplicationDocumentsCheckboxGrid documentOptions={documentOptions} selectedIds={selectedIds} onToggle={(id) => setSelectedIds((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>{tCommon("cancel")}</Button>
        <Button type="submit" disabled={pending}>{pending ? tCommon("loading") : t("dialogs.editDocs.save")}</Button>
      </DialogFooter>
    </form>
  );
}

export function EditApplicationDocsDialog({
  open,
  onOpenChange,
  app,
  documentOptions,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  app: ApplicationListItem | null;
  documentOptions: StudentApplicationDocOption[];
}) {
  const t = useTranslations("applications.dialogs.editDocs");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{app?.universityName}</DialogDescription>
        </DialogHeader>
        {open && app ? (
          <EditDocumentsFormBody
            key={app.id}
            app={app}
            documentOptions={documentOptions}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
