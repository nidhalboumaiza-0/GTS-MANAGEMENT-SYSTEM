"use client";

import * as React from "react";
import { AlertCircle, Camera, Languages, Plus, UploadCloud } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/progress-bar";
import { DOCUMENT_INPUT_ACCEPT } from "../schemas";
import type { ChecklistDocumentItem, DocumentChecklistStatus, DocumentFileKind } from "../types";
import type { UploadProgressState } from "./use-document-upload";

type UploadHandler = (files: FileList | File[] | null, kind: DocumentFileKind) => void;

interface UploadInputSpec {
  id: string;
  ref: React.RefObject<HTMLInputElement | null>;
  multiple: boolean;
  capture?: "environment";
  kind: DocumentFileKind;
  ariaLabel: string;
}

/** What a file dropped or picked first means, given where the document stands. */
export function getPrimaryFileKind(status: DocumentChecklistStatus): DocumentFileKind {
  return status === "to_translate" ? "translation" : "original";
}

function HiddenUploadInputs({ specs, disabled, onUpload }: { specs: UploadInputSpec[]; disabled: boolean; onUpload: UploadHandler }) {
  return (
    <>
      {specs.map((spec) => (
        <input
          key={spec.id}
          ref={spec.ref}
          type="file"
          tabIndex={-1}
          multiple={spec.multiple}
          accept={DOCUMENT_INPUT_ACCEPT}
          capture={spec.capture}
          disabled={disabled}
          aria-label={spec.ariaLabel}
          className="sr-only"
          onChange={(e) => {
            onUpload(e.target.files, spec.kind);
            e.target.value = "";
          }}
        />
      ))}
    </>
  );
}

function PrimaryUploadButton({ item, disabled, onClick }: { item: ChecklistDocumentItem; disabled: boolean; onClick: () => void }) {
  const t = useTranslations("documents.actions");
  const needsFile = item.status === "missing" || item.status === "rejected" || item.status === "to_translate";
  const label = item.status === "to_translate" ? t("uploadTranslation") : t(needsFile ? "upload" : "addFile");
  const Icon = needsFile ? UploadCloud : Plus;
  return (
    <Button type="button" size="sm" variant={needsFile ? "outline" : "ghost"} disabled={disabled} onClick={onClick}>
      <Icon className="size-3.5" aria-hidden="true" />
      <span>{label}</span>
    </Button>
  );
}

/** Buttons that add a file to one document. The camera only appears on phones and tablets. */
export function DocumentUploadButtons({ item, disabled, onUpload }: { item: ChecklistDocumentItem; disabled: boolean; onUpload: UploadHandler }) {
  const t = useTranslations("documents");
  const origPicker = React.useRef<HTMLInputElement>(null);
  const origCam = React.useRef<HTMLInputElement>(null);
  const transPicker = React.useRef<HTMLInputElement>(null);
  const transCam = React.useRef<HTMLInputElement>(null);
  const name = item.documentName;
  const isTranslationFirst = getPrimaryFileKind(item.status) === "translation";

  const specs: UploadInputSpec[] = [
    { id: "op", ref: origPicker, multiple: true, kind: "original", ariaLabel: t("upload.pickerAria", { name }) },
    { id: "oc", ref: origCam, multiple: false, capture: "environment", kind: "original", ariaLabel: t("upload.cameraAria", { name }) },
    { id: "tp", ref: transPicker, multiple: true, kind: "translation", ariaLabel: t("upload.translationPickerAria", { name }) },
    { id: "tc", ref: transCam, multiple: false, capture: "environment", kind: "translation", ariaLabel: t("upload.translationCameraAria", { name }) },
  ];

  return (
    <>
      <HiddenUploadInputs specs={specs} disabled={disabled} onUpload={onUpload} />
      <PrimaryUploadButton item={item} disabled={disabled} onClick={() => (isTranslationFirst ? transPicker : origPicker).current?.click()} />
      <Button type="button" size="sm" variant="ghost" className="hidden pointer-coarse:inline-flex" disabled={disabled} onClick={() => (isTranslationFirst ? transCam : origCam).current?.click()}>
        <Camera className="size-3.5" aria-hidden="true" />
        <span>{t("actions.takePhoto")}</span>
      </Button>
      {item.needsTranslation && !isTranslationFirst ? (
        <Button type="button" size="sm" variant="ghost" disabled={disabled} onClick={() => transPicker.current?.click()}>
          <Languages className="size-3.5" aria-hidden="true" />
          <span>{t("actions.uploadTranslation")}</span>
        </Button>
      ) : null}
    </>
  );
}

export function UploadFeedback({ progress, errorMessage }: { progress: UploadProgressState | null; errorMessage?: string }) {
  const t = useTranslations("documents.upload");
  if (!progress && !errorMessage) return null;
  return (
    <div className="space-y-2">
      {progress ? (
        <ProgressBar
          value={progress.percent}
          max={100}
          label={t("progressLabel", { name: progress.fileName, current: progress.currentIndex, total: progress.totalFiles })}
        />
      ) : null}
      {errorMessage ? (
        <p role="alert" className="inline-flex items-center gap-1.5 text-xs font-medium text-danger-fg">
          <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </p>
      ) : null}
    </div>
  );
}
