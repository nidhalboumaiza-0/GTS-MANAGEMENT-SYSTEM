"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { useToast } from "@/components/ui/toast";
import { uploadFileToSignedUrl } from "@/features/documents";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import {
  finalizeStudentPhotoAction,
  getStudentIdPhotoSourceAction,
  prepareStudentPhotoUploadAction,
  removeStudentPhotoAction,
} from "../photo-actions";
import { validateStudentPhotoFile } from "../photo-crop";

async function uploadExistingStudentPhoto(studentId: string, file: File, locale: AppLocale) {
  const prep = await prepareStudentPhotoUploadAction({ studentId, locale });
  if (!prep.ok || !prep.signedUrl || !prep.storagePath) {
    return { ok: false, photoUrl: null as string | null };
  }
  await uploadFileToSignedUrl({ signedUrl: prep.signedUrl, file });
  const fin = await finalizeStudentPhotoAction({ studentId, storagePath: prep.storagePath, locale });
  return { ok: Boolean(fin.ok), photoUrl: fin.photoUrl ?? null };
}

async function fetchIdPhotoBlobUrl(studentId: string, locale: AppLocale) {
  const res = await getStudentIdPhotoSourceAction({ studentId, locale });
  if (!res.ok || !res.signedUrl) return { ok: false as const, errorKey: "noIdPhoto" as const };
  try {
    const response = await fetch(res.signedUrl);
    if (!response.ok) return { ok: false as const, errorKey: "loadFailed" as const };
    return { ok: true as const, objectUrl: URL.createObjectURL(await response.blob()) };
  } catch {
    return { ok: false as const, errorKey: "loadFailed" as const };
  }
}

function useCropSourceDialog(studentId?: string) {
  const t = useTranslations("students.photo");
  const locale = useLocale() as AppLocale;
  const { toast } = useToast();
  const [cropSrc, setCropSrc] = React.useState<string | null>(null);
  const [cropOpen, setCropOpen] = React.useState(false);
  const [loadingIdDoc, setLoadingIdDoc] = React.useState(false);

  React.useEffect(() => () => { if (cropSrc?.startsWith("blob:")) URL.revokeObjectURL(cropSrc); }, [cropSrc]);

  function openCrop(nextUrl: string) {
    setCropSrc((prev) => { if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev); return nextUrl; });
    setCropOpen(true);
  }

  function handlePickedFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const check = validateStudentPhotoFile(file);
    if (!check.ok) { toast({ title: t(check.reason), tone: "danger" }); return; }
    openCrop(URL.createObjectURL(file));
  }

  async function handleUseIdPhoto() {
    if (!studentId) return;
    setLoadingIdDoc(true);
    const res = await fetchIdPhotoBlobUrl(studentId, locale);
    setLoadingIdDoc(false);
    if (!res.ok) { toast({ title: t(res.errorKey), tone: "danger" }); return; }
    openCrop(res.objectUrl);
  }

  return { cropSrc, cropOpen, setCropOpen, loadingIdDoc, handlePickedFile, handleUseIdPhoto };
}

export function useStudentPhotoHandlers(p: {
  studentId?: string;
  initialPhotoUrl?: string | null;
  onStagedFileChange?: (file: File | null) => void;
}) {
  const t = useTranslations("students.photo");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const crop = useCropSourceDialog(p.studentId);
  const [localOverride, setLocalOverride] = React.useState<string | null | undefined>(undefined);
  const [confirmRemove, setConfirmRemove] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  const handleConfirmCrop = async (croppedFile: File) => {
    if (!p.studentId) {
      setLocalOverride((prev) => { if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev); return URL.createObjectURL(croppedFile); });
      p.onStagedFileChange?.(croppedFile);
      crop.setCropOpen(false);
      return;
    }
    setBusy(true);
    const res = await uploadExistingStudentPhoto(p.studentId, croppedFile, locale).catch(() => ({ ok: false, photoUrl: null }));
    setBusy(false);
    if (!res.ok) { toast({ title: t("uploadFailed"), tone: "danger" }); return; }
    setLocalOverride(res.photoUrl ?? null);
    crop.setCropOpen(false);
    toast({ title: t("savedToast"), tone: "success" });
    router.refresh();
  };

  const handleRemove = async () => {
    if (!p.studentId) { setLocalOverride(null); p.onStagedFileChange?.(null); setConfirmRemove(false); return; }
    setBusy(true);
    const res = await removeStudentPhotoAction({ studentId: p.studentId, locale });
    setBusy(false);
    setConfirmRemove(false);
    if (!res.ok) { toast({ title: t("removeFailed"), tone: "danger" }); return; }
    setLocalOverride(null);
    toast({ title: t("removedToast"), tone: "success" });
    router.refresh();
  };

  return {
    photoUrl: localOverride !== undefined ? localOverride : (p.initialPhotoUrl ?? null),
    ...crop,
    confirmRemove,
    setConfirmRemove,
    busy,
    handleConfirmCrop,
    handleRemove,
  };
}
