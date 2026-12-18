"use client";

import * as React from "react";
import { Camera, ImagePlus, Trash2, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { StudentAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { StudentPhotoCropDialog } from "./student-photo-crop-dialog";
import { useStudentPhotoHandlers } from "./use-student-photo";

function AvatarTrigger({
  canEdit,
  photoUrl,
  studentName,
  seed,
  compact,
  onClick,
  ariaLabel,
}: {
  canEdit: boolean;
  photoUrl: string | null;
  studentName: string;
  seed: string;
  compact: boolean;
  onClick: () => void;
  ariaLabel: string;
}) {
  const avatar = <StudentAvatar name={studentName} photoUrl={photoUrl} seed={seed} size={compact ? "md" : "lg"} />;
  if (!canEdit) return avatar;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className="group relative rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {avatar}
      <span className="absolute -bottom-0.5 -end-0.5 inline-flex size-6 items-center justify-center rounded-full border border-border bg-surface text-foreground shadow-sm transition-colors group-hover:bg-surface-muted">
        <Camera className="size-3.5" aria-hidden="true" />
      </span>
    </button>
  );
}

function PhotoActionButtons(p: {
  hasPhoto: boolean;
  busy: boolean;
  loadingIdDoc: boolean;
  showUseIdPhoto: boolean;
  onPickFile: () => void;
  onPickCamera: () => void;
  onUseIdPhoto: () => void;
  onAskRemove: () => void;
}) {
  const t = useTranslations("students.photo");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" variant="outline" size="sm" disabled={p.busy} onClick={p.onPickFile}>
        <Upload className="size-3.5" aria-hidden="true" />
        <span>{t(p.hasPhoto ? "changeButton" : "chooseButton")}</span>
      </Button>
      <Button type="button" variant="outline" size="sm" disabled={p.busy} onClick={p.onPickCamera}>
        <Camera className="size-3.5" aria-hidden="true" />
        <span>{t("cameraButton")}</span>
      </Button>
      {p.showUseIdPhoto ? (
        <Button type="button" variant="outline" size="sm" disabled={p.busy || p.loadingIdDoc} onClick={p.onUseIdPhoto}>
          <ImagePlus className="size-3.5" aria-hidden="true" />
          <span>{t("useIdPhotoButton")}</span>
        </Button>
      ) : null}
      {p.hasPhoto ? (
        <Button type="button" variant="ghost" size="sm" disabled={p.busy} onClick={p.onAskRemove} aria-label={t("removeButton")}>
          <Trash2 className="size-3.5 text-danger" aria-hidden="true" />
          <span>{t("removeButton")}</span>
        </Button>
      ) : null}
    </div>
  );
}

export function StudentPhotoControl({
  studentId,
  studentName,
  initialPhotoUrl,
  canEdit,
  hasIdPhotoImage = false,
  compact = false,
  onStagedFileChange,
}: {
  studentId?: string;
  studentName: string;
  initialPhotoUrl?: string | null;
  canEdit: boolean;
  hasIdPhotoImage?: boolean;
  compact?: boolean;
  onStagedFileChange?: (file: File | null) => void;
}) {
  const t = useTranslations("students.photo");
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const cameraInputRef = React.useRef<HTMLInputElement>(null);
  const h = useStudentPhotoHandlers({ studentId, initialPhotoUrl, onStagedFileChange });

  return (
    <div className="flex flex-wrap items-center gap-3">
      <AvatarTrigger canEdit={canEdit} photoUrl={h.photoUrl} studentName={studentName} seed={studentId ?? studentName} compact={compact} onClick={() => fileInputRef.current?.click()} ariaLabel={t(h.photoUrl ? "changeLabel" : "addLabel")} />
      {canEdit ? (
        <>
          <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={h.handlePickedFile} />
          <input ref={cameraInputRef} type="file" accept="image/*" capture="user" className="hidden" onChange={h.handlePickedFile} />
          <PhotoActionButtons hasPhoto={Boolean(h.photoUrl)} busy={h.busy} loadingIdDoc={h.loadingIdDoc} showUseIdPhoto={Boolean(studentId && hasIdPhotoImage)} onPickFile={() => fileInputRef.current?.click()} onPickCamera={() => cameraInputRef.current?.click()} onUseIdPhoto={() => void h.handleUseIdPhoto()} onAskRemove={() => h.setConfirmRemove(true)} />
        </>
      ) : null}
      <StudentPhotoCropDialog open={h.cropOpen} imageSrc={h.cropSrc} saving={h.busy} onOpenChange={h.setCropOpen} onConfirmCrop={h.handleConfirmCrop} />
      <ConfirmDialog open={h.confirmRemove} onOpenChange={h.setConfirmRemove} title={t("removeTitle")} description={t("removeDescription")} confirmLabel={t("removeButton")} pending={h.busy} onConfirm={h.handleRemove} />
    </div>
  );
}
