"use client";

import * as React from "react";
import { ArrowRight, CheckCircle2, Clock, FileWarning, FolderOpen, Plus, Upload } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { DOCUMENT_STATUS_CONFIG } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PaneSection } from "@/components/ui/pane-section";
import { useToast } from "@/components/ui/toast";
import { TONE_TEXT } from "@/components/ui/tone";
import { addManualStudentDocumentAction, DOCUMENT_INPUT_ACCEPT, useDocumentUpload } from "@/features/documents";
import { Link, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import type { ApplicationListItem, ApplicationRequiredDocItem } from "../types";

type UploadHook = ReturnType<typeof useDocumentUpload>;

function getNextAction(app: ApplicationListItem, docs: ApplicationRequiredDocItem[]) {
  if (app.status === "submitted") return { tone: "info" as const, icon: Clock, key: "waitingResponse", count: 0 };
  if (app.status === "accepted") return { tone: "success" as const, icon: CheckCircle2, key: "acceptedDone", count: 0 };
  if (app.status === "refused" || app.status === "withdrawn") return null;
  const missingCount = docs.filter((d) => d.status === "missing" || d.status === "rejected").length;
  if (missingCount > 0) return { tone: "warning" as const, icon: FileWarning, key: "missingDocs", count: missingCount };
  return docs.length > 0 ? { tone: "success" as const, icon: CheckCircle2, key: "readyToSend", count: docs.length } : null;
}

function UploadDocButton({ doc, upload }: { doc: ApplicationRequiredDocItem; upload: UploadHook }) {
  const t = useTranslations("applications.requiredDocs");
  const inputRef = React.useRef<HTMLInputElement>(null);
  const docId = doc.studentDocumentId;
  if (!docId) return null;
  const isUploading = upload.progress?.studentDocumentId === docId;

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={DOCUMENT_INPUT_ACCEPT}
        aria-label={t("uploadAria", { name: doc.documentName })}
        className="sr-only"
        onChange={(e) => {
          if (e.target.files?.length) void upload.uploadFiles({ studentDocumentId: docId, fileList: e.target.files, kind: "original" });
          e.target.value = "";
        }}
      />
      <Button type="button" variant="outline" size="sm" disabled={isUploading} className="h-7 px-2 text-xs" onClick={() => inputRef.current?.click()}>
        <Upload className="size-3" aria-hidden="true" />
        <span>{isUploading ? `${upload.progress?.percent ?? 0}%` : t("upload")}</span>
      </Button>
    </>
  );
}

interface DocRowActionProps {
  doc: ApplicationRequiredDocItem;
  studentId: string;
  canEdit: boolean;
  applicationFileId?: string | null;
  upload: UploadHook;
  addingDocTypeId: string | null;
  onAddToFile: (doc: ApplicationRequiredDocItem) => void;
}

function DocQuickAction(p: DocRowActionProps) {
  const t = useTranslations("applications.requiredDocs");
  const needsAction = p.doc.status === "missing" || p.doc.status === "rejected";
  if (!needsAction) return null;
  const showUpload = p.canEdit && Boolean(p.doc.studentDocumentId);
  const showAdd = p.canEdit && !p.doc.studentDocumentId && Boolean(p.applicationFileId);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {showUpload ? <UploadDocButton doc={p.doc} upload={p.upload} /> : null}
      {showAdd ? (
        <Button type="button" variant="outline" size="sm" disabled={p.addingDocTypeId === p.doc.documentTypeId} className="h-7 px-2 text-xs" onClick={() => p.onAddToFile(p.doc)}>
          <Plus className="size-3" aria-hidden="true" />
          <span>{t("addToFile")}</span>
        </Button>
      ) : null}
      <Button asChild variant="ghost" size="sm" className="h-7 px-2 text-xs text-primary">
        <Link href={`/students/${p.studentId}?tab=overview`}>
          <span>{t("goToFile")}</span>
          <ArrowRight className="size-3 rtl:rotate-180" aria-hidden="true" />
        </Link>
      </Button>
    </div>
  );
}

function RequiredDocRow(p: DocRowActionProps) {
  const t = useTranslations("applications.requiredDocs");
  const tStatus = useTranslations("statuses.document");
  const format = useFormatter();
  const { tone, icon: Icon } = DOCUMENT_STATUS_CONFIG[p.doc.status];
  const sentLabel = p.doc.sentOn ? format.dateTime(new Date(`${p.doc.sentOn}T12:00:00Z`), { dateStyle: "medium" }) : null;

  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-foreground">{p.doc.documentName}</span>
          {p.doc.origin === "university" ? <span className="text-muted-foreground">({t("universityOrigin")})</span> : null}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <span className={cn("inline-flex items-center gap-1 font-medium", TONE_TEXT[tone])}>
            <Icon className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{tStatus(p.doc.status)}</span>
          </span>
          {sentLabel ? <span className="text-muted-foreground">{t("sentOn", { date: sentLabel })}</span> : null}
        </div>
        {p.doc.note ? <p className="text-muted-foreground">{p.doc.note}</p> : null}
      </div>
      <DocQuickAction {...p} />
    </li>
  );
}

function useAddMissingDoc(applicationFileId?: string | null) {
  const t = useTranslations("applications.requiredDocs");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [addingId, setAddingId] = React.useState<string | null>(null);

  async function addToFile(doc: ApplicationRequiredDocItem) {
    if (!applicationFileId) return;
    setAddingId(doc.documentTypeId);
    const res = await addManualStudentDocumentAction({
      studentFileId: applicationFileId,
      documentTypeId: doc.documentTypeId,
      isRequired: true,
      needsTranslation: doc.needsTranslation,
      note: doc.note ?? undefined,
      locale,
    });
    setAddingId(null);
    if (!res.ok) return toast({ title: t("addToFileError"), tone: "danger" });
    toast({ title: t("addToFileSuccess"), tone: "success" });
    router.refresh();
  }
  return { addingId, addToFile };
}

export function ApplicationDocumentsSection({
  app,
  canEdit,
  applicationFileId,
}: {
  app: ApplicationListItem;
  canEdit: boolean;
  applicationFileId?: string | null;
}) {
  const t = useTranslations("applications.requiredDocs");
  const upload = useDocumentUpload();
  const { addingId, addToFile } = useAddMissingDoc(applicationFileId);
  const docs = app.requiredDocs ?? [];
  const next = getNextAction(app, docs);
  if (!next && docs.length === 0) return null;

  return (
    <PaneSection as="h4" icon={FolderOpen} title={t("sectionTitle", { count: docs.length })} className="space-y-2.5 bg-surface-subtle/30 py-3">
      {next ? (
        <p className={cn("inline-flex items-center gap-1.5 text-xs font-semibold", TONE_TEXT[next.tone])}>
          <next.icon className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{t(`next.${next.key}`, { count: next.count })}</span>
        </p>
      ) : null}
      {docs.length > 0 ? (
        <ul className="divide-y divide-border border-t border-border">
          {docs.map((doc) => (
            <RequiredDocRow key={doc.documentTypeId} doc={doc} studentId={app.studentId} canEdit={canEdit} applicationFileId={applicationFileId} upload={upload} addingDocTypeId={addingId} onAddToFile={(d) => void addToFile(d)} />
          ))}
        </ul>
      ) : null}
    </PaneSection>
  );
}
