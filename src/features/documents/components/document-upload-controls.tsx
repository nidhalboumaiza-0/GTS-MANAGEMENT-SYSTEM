"use client";

import * as React from "react";
import { AlertCircle, Camera, Languages, UploadCloud } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/progress-bar";
import { cn } from "@/lib/utils";
import { DOCUMENT_INPUT_ACCEPT } from "../schemas";
import type { DocumentChecklistStatus, DocumentFileKind } from "../types";
import type { UploadProgressState } from "./use-document-upload";

interface DocumentUploadControlsProps {
  studentDocumentId: string;
  documentName: string;
  status: DocumentChecklistStatus;
  needsTranslation: boolean;
  disabled: boolean;
  progress: UploadProgressState | null;
  errorMessage?: string;
  onUpload: (files: FileList | File[] | null, kind: DocumentFileKind) => void;
}

interface UploadInputSpec {
  id: string;
  ref: React.RefObject<HTMLInputElement | null>;
  multiple: boolean;
  capture?: "environment";
  kind: DocumentFileKind;
  ariaLabel: string;
}

function HiddenUploadInputs({
  specs,
  disabled,
  onUpload,
}: {
  specs: UploadInputSpec[];
  disabled: boolean;
  onUpload: (files: FileList | null, kind: DocumentFileKind) => void;
}) {
  return (
    <>
      {specs.map((spec) => (
        <input
          key={spec.id}
          ref={spec.ref}
          type="file"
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

function DropzoneButtons({
  primaryIsTranslation,
  highlightPrimary,
  needsTranslation,
  disabled,
  onTriggerPrimary,
  onTriggerCamera,
  onTriggerAlternate,
}: {
  primaryIsTranslation: boolean;
  highlightPrimary: boolean;
  needsTranslation: boolean;
  disabled: boolean;
  onTriggerPrimary: () => void;
  onTriggerCamera: () => void;
  onTriggerAlternate: () => void;
}) {
  const t = useTranslations("documents");
  const primaryLabel = primaryIsTranslation
    ? t("actions.uploadTranslation")
    : t("actions.upload");
  const altLabel = primaryIsTranslation
    ? t("actions.uploadOriginal")
    : t("actions.uploadTranslation");

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant={highlightPrimary ? "default" : "outline"}
        disabled={disabled}
        onClick={onTriggerPrimary}
      >
        <UploadCloud className="size-3.5" aria-hidden="true" />
        <span>{primaryLabel}</span>
      </Button>
      <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={onTriggerCamera}>
        <Camera className="size-3.5" aria-hidden="true" />
        <span>{t("actions.takePhoto")}</span>
      </Button>
      {needsTranslation ? (
        <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={onTriggerAlternate}>
          <Languages className="size-3.5" aria-hidden="true" />
          <span>{altLabel}</span>
        </Button>
      ) : null}
      <span className="text-xs text-muted-foreground">{t("upload.dropHint")}</span>
    </>
  );
}

function UploadDropArea({
  primaryIsTranslation,
  highlightPrimary,
  needsTranslation,
  disabled,
  onTriggerPrimary,
  onTriggerCamera,
  onTriggerAlternate,
  onDropFiles,
}: {
  primaryIsTranslation: boolean;
  highlightPrimary: boolean;
  needsTranslation: boolean;
  disabled: boolean;
  onTriggerPrimary: () => void;
  onTriggerCamera: () => void;
  onTriggerAlternate: () => void;
  onDropFiles: (files: FileList | null) => void;
}) {
  const [dragging, setDragging] = React.useState(false);
  return (
    <div
      data-slot="document-dropzone"
      onDragOver={(e) => { e.preventDefault(); if (!disabled) setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => { e.preventDefault(); setDragging(false); if (!disabled) onDropFiles(e.dataTransfer.files); }}
      className={cn(
        "flex flex-wrap items-center gap-2 rounded-control border border-dashed p-2.5 transition-colors duration-fast",
        dragging ? "border-primary bg-primary-subtle" : "border-border-strong bg-surface",
      )}
    >
      <DropzoneButtons
        primaryIsTranslation={primaryIsTranslation}
        highlightPrimary={highlightPrimary}
        needsTranslation={needsTranslation}
        disabled={disabled}
        onTriggerPrimary={onTriggerPrimary}
        onTriggerCamera={onTriggerCamera}
        onTriggerAlternate={onTriggerAlternate}
      />
    </div>
  );
}

export function DocumentUploadControls(props: DocumentUploadControlsProps) {
  const t = useTranslations("documents");
  const origPicker = React.useRef<HTMLInputElement>(null);
  const origCam = React.useRef<HTMLInputElement>(null);
  const transPicker = React.useRef<HTMLInputElement>(null);
  const transCam = React.useRef<HTMLInputElement>(null);

  const primaryIsTranslation = props.status === "to_translate";
  const primaryKind: DocumentFileKind = primaryIsTranslation ? "translation" : "original";
  const activeProgress =
    props.progress?.studentDocumentId === props.studentDocumentId ? props.progress : null;

  const specs: UploadInputSpec[] = [
    { id: "op", ref: origPicker, multiple: true, kind: "original", ariaLabel: t("upload.pickerAria", { name: props.documentName }) },
    { id: "oc", ref: origCam, multiple: false, capture: "environment", kind: "original", ariaLabel: t("upload.cameraAria", { name: props.documentName }) },
    { id: "tp", ref: transPicker, multiple: true, kind: "translation", ariaLabel: t("upload.translationPickerAria", { name: props.documentName }) },
    { id: "tc", ref: transCam, multiple: false, capture: "environment", kind: "translation", ariaLabel: t("upload.translationCameraAria", { name: props.documentName }) },
  ];

  return (
    <div className="space-y-2">
      <HiddenUploadInputs specs={specs} disabled={props.disabled} onUpload={props.onUpload} />
      <UploadDropArea
        primaryIsTranslation={primaryIsTranslation}
        highlightPrimary={props.status === "missing" || props.status === "rejected" || primaryIsTranslation}
        needsTranslation={props.needsTranslation}
        disabled={props.disabled}
        onTriggerPrimary={() => (primaryIsTranslation ? transPicker : origPicker).current?.click()}
        onTriggerCamera={() => (primaryIsTranslation ? transCam : origCam).current?.click()}
        onTriggerAlternate={() => (primaryIsTranslation ? origPicker : transPicker).current?.click()}
        onDropFiles={(files) => props.onUpload(files, primaryKind)}
      />
      {activeProgress ? (
        <ProgressBar
          value={activeProgress.percent}
          max={100}
          label={t("upload.progressLabel", { name: activeProgress.fileName, current: activeProgress.currentIndex, total: activeProgress.totalFiles })}
        />
      ) : null}
      {props.errorMessage ? (
        <p role="alert" className="inline-flex items-center gap-1.5 text-xs font-medium text-danger-fg">
          <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{props.errorMessage}</span>
        </p>
      ) : null}
    </div>
  );
}
