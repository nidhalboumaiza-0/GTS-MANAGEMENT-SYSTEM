"use client";

import * as React from "react";
import { Camera, ImagePlus, Trash2, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { StudentAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { StudentPhotoCropDialog } from "./student-photo-crop-dialog";
import { useStudentPhotoHandlers } from "./use-student-photo";

function EditableAvatar({ photoUrl, studentName, seed, compact }: { photoUrl: string | null; studentName: string; seed: string; compact: boolean }) {
  return (
    <>
      <StudentAvatar name={studentName} photoUrl={photoUrl} seed={seed} size={compact ? "md" : "lg"} />
      <span className="absolute -bottom-0.5 -end-0.5 inline-flex size-6 items-center justify-center rounded-full border border-border bg-surface text-foreground shadow-sm transition-colors group-hover:bg-surface-muted">
        <Camera className="size-3.5" aria-hidden="true" />
      </span>
    </>
  );
}

const AVATAR_BUTTON_CLASS = "group relative shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

interface PhotoActions {
  hasPhoto: boolean;
  busy: boolean;
  loadingIdDoc: boolean;
  showUseIdPhoto: boolean;
  onPickFile: () => void;
  onPickCamera: () => void;
  onUseIdPhoto: () => void;
  onAskRemove: () => void;
}

/** On the student page the photo is a detail: its actions open from the avatar. */
function PhotoMenu({ label, children, ...p }: PhotoActions & { label: string; children: React.ReactNode }) {
  const t = useTranslations("students.photo");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={label} disabled={p.busy} className={AVATAR_BUTTON_CLASS}>{children}</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem onSelect={p.onPickFile}><Upload aria-hidden="true" /><span>{t(p.hasPhoto ? "changeButton" : "chooseButton")}</span></DropdownMenuItem>
        <DropdownMenuItem onSelect={p.onPickCamera}><Camera aria-hidden="true" /><span>{t("cameraButton")}</span></DropdownMenuItem>
        {p.showUseIdPhoto ? <DropdownMenuItem disabled={p.loadingIdDoc} onSelect={p.onUseIdPhoto}><ImagePlus aria-hidden="true" /><span>{t("useIdPhotoButton")}</span></DropdownMenuItem> : null}
        {p.hasPhoto ? <DropdownMenuItem tone="danger" onSelect={p.onAskRemove}><Trash2 aria-hidden="true" /><span>{t("removeButton")}</span></DropdownMenuItem> : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function PhotoActionButtons(p: PhotoActions) {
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

function PhotoButtons({ label, children, ...actions }: PhotoActions & { label: string; children: React.ReactNode }) {
  return (
    <>
      <button type="button" onClick={actions.onPickFile} aria-label={label} className={AVATAR_BUTTON_CLASS}>{children}</button>
      <PhotoActionButtons {...actions} />
    </>
  );
}

export function StudentPhotoControl({
  studentId,
  studentName,
  initialPhotoUrl,
  canEdit,
  hasIdPhotoImage = false,
  compact = false,
  actionsInMenu = false,
  onStagedFileChange,
}: {
  studentId?: string;
  studentName: string;
  initialPhotoUrl?: string | null;
  canEdit: boolean;
  hasIdPhotoImage?: boolean;
  compact?: boolean;
  actionsInMenu?: boolean;
  onStagedFileChange?: (file: File | null) => void;
}) {
  const t = useTranslations("students.photo");
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const cameraInputRef = React.useRef<HTMLInputElement>(null);
  const h = useStudentPhotoHandlers({ studentId, initialPhotoUrl, onStagedFileChange });

  const label = t(h.photoUrl ? "changeLabel" : "addLabel");
  const actions: PhotoActions = {
    hasPhoto: Boolean(h.photoUrl),
    busy: h.busy,
    loadingIdDoc: h.loadingIdDoc,
    showUseIdPhoto: Boolean(studentId && hasIdPhotoImage),
    onPickFile: () => fileInputRef.current?.click(),
    onPickCamera: () => cameraInputRef.current?.click(),
    onUseIdPhoto: () => void h.handleUseIdPhoto(),
    onAskRemove: () => h.setConfirmRemove(true),
  };
  const seed = studentId ?? studentName;
  if (!canEdit) return <StudentAvatar name={studentName} photoUrl={h.photoUrl} seed={seed} size={compact ? "md" : "lg"} />;
  const avatar = <EditableAvatar photoUrl={h.photoUrl} studentName={studentName} seed={seed} compact={compact} />;

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-3">
      {actionsInMenu ? <PhotoMenu label={label} {...actions}>{avatar}</PhotoMenu> : <PhotoButtons label={label} {...actions}>{avatar}</PhotoButtons>}
      <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={h.handlePickedFile} />
      <input ref={cameraInputRef} type="file" accept="image/*" capture="user" className="hidden" onChange={h.handlePickedFile} />
      <StudentPhotoCropDialog open={h.cropOpen} imageSrc={h.cropSrc} saving={h.busy} onOpenChange={h.setCropOpen} onConfirmCrop={h.handleConfirmCrop} />
      <ConfirmDialog open={h.confirmRemove} onOpenChange={h.setConfirmRemove} title={t("removeTitle")} description={t("removeDescription")} confirmLabel={t("removeButton")} pending={h.busy} onConfirm={h.handleRemove} />
    </div>
  );
}
