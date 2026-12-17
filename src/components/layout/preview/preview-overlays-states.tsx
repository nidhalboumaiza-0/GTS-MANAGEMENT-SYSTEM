"use client";

import * as React from "react";
import { FilePlus2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { FileDropzone } from "@/components/ui/file-dropzone";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";

function SampleDialogButton({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("preview");
  const tCommon = useTranslations("common");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline">
          {t("labels.openDialog")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("labels.dialogTitle")}</DialogTitle>
          <DialogDescription>{t("labels.dialogDescription")}</DialogDescription>
        </DialogHeader>
        <p className="mt-4 text-sm text-foreground">{t("labels.dialogBody")}</p>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {tCommon("close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PreviewOverlaysCard() {
  const t = useTranslations("preview");
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  const trigger = (tone: "success" | "warning" | "danger", key: "Success" | "Warning" | "Danger") =>
    toast({
      tone,
      title: t(`labels.toast${key}Title`),
      description: t(`labels.toast${key}Description`),
    });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("sections.overlays")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-3">
        <SampleDialogButton open={dialogOpen} onOpenChange={setDialogOpen} />
        <Button type="button" variant="destructive" onClick={() => setConfirmOpen(true)}>
          {t("labels.openConfirm")}
        </Button>
        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title={t("labels.confirmTitle")}
          description={t("labels.confirmDescription")}
          confirmLabel={t("labels.confirmAction")}
          onConfirm={() => {
            setConfirmOpen(false);
            trigger("success", "Success");
          }}
        />
        <Button type="button" variant="secondary" onClick={() => trigger("success", "Success")}>
          {t("labels.triggerToastSuccess")}
        </Button>
        <Button type="button" variant="secondary" onClick={() => trigger("warning", "Warning")}>
          {t("labels.triggerToastWarning")}
        </Button>
        <Button type="button" variant="secondary" onClick={() => trigger("danger", "Danger")}>
          {t("labels.triggerToastDanger")}
        </Button>
      </CardContent>
    </Card>
  );
}

export function PreviewStatesAndDropzone() {
  const t = useTranslations("preview");
  const [files, setFiles] = React.useState<File[]>([]);

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{t("sections.dropzone")}</CardTitle>
        </CardHeader>
        <CardContent>
          <FileDropzone files={files} onFilesChange={setFiles} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("sections.states")}</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <EmptyState
            title={t("labels.emptyTitle")}
            description={t("labels.emptyDescription")}
            icon={<FilePlus2 className="size-5" aria-hidden="true" />}
            action={<Button type="button">{t("labels.emptyAction")}</Button>}
          />
          <div className="space-y-3 rounded-card border border-border bg-surface p-5">
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-10 w-full" />
          </div>
        </CardContent>
      </Card>
    </>
  );
}
