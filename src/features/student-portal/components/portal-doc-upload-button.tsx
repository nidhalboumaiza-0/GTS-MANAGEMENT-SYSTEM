"use client";

import * as React from "react";
import { Loader2, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";

const ALLOWED_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"]);
const MAX_BYTES = 10_485_760;

async function postJson<T>(url: string, body: Record<string, unknown>): Promise<{ ok: boolean; data: T | null }> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => null)) as T | null;
  return { ok: res.ok, data };
}

async function finalizeStudentFile(studentDocumentId: string, storagePath: string, file: File): Promise<{ ok: true } | { ok: false; errorKey: string }> {
  const done = await postJson<{ ok?: boolean; errorKey?: string }>("/api/portal/documents/complete-upload", {
    studentDocumentId,
    storagePath,
    originalName: file.name || "document",
    mimeType: file.type,
    size: file.size,
  });
  return done.ok && done.data?.ok ? { ok: true } : { ok: false, errorKey: done.data?.errorKey ?? "uploadFailed" };
}

async function uploadStudentFile(studentDocumentId: string, file: File): Promise<{ ok: true } | { ok: false; errorKey: string }> {
  const prep = await postJson<{ signedUrl?: string; storagePath?: string; errorKey?: string }>("/api/portal/documents/upload-url", {
    studentDocumentId,
    mimeType: file.type,
    size: file.size,
  });
  if (!prep.ok || !prep.data?.signedUrl || !prep.data.storagePath) {
    return { ok: false, errorKey: prep.data?.errorKey ?? "uploadFailed" };
  }
  const putRes = await fetch(prep.data.signedUrl, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
  if (!putRes.ok) return { ok: false, errorKey: "uploadFailed" };
  return finalizeStudentFile(studentDocumentId, prep.data.storagePath, file);
}

function validateSelectedFile(file: File): "invalidFile" | "tooLarge" | null {
  if (!ALLOWED_TYPES.has(file.type)) return "invalidFile";
  if (file.size <= 0 || file.size > MAX_BYTES) return "tooLarge";
  return null;
}

export function PortalDocUploadButton({ documentId, documentLabel, isResubmit }: { documentId: string; documentLabel: string; isResubmit: boolean }) {
  const t = useTranslations("portal.documents.upload");
  const router = useRouter();
  const { toast } = useToast();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = React.useState(false);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const validationErr = validateSelectedFile(file);
    if (validationErr) return toast({ title: t(`errors.${validationErr}`), tone: "danger" });

    setUploading(true);
    try {
      const result = await uploadStudentFile(documentId, file);
      if (!result.ok) {
        const key = result.errorKey === "invalidFile" || result.errorKey === "notAllowed" ? result.errorKey : "uploadFailed";
        return toast({ title: t(`errors.${key}`), tone: "danger" });
      }
      toast({ title: t("successTitle"), description: t("successDescription", { name: documentLabel }), tone: "success" });
      router.refresh();
    } catch {
      toast({ title: t("errors.uploadFailed"), tone: "danger" });
    } finally {
      setUploading(false);
    }
  }

  return (
    <>
      <input ref={inputRef} type="file" tabIndex={-1} accept="application/pdf,image/jpeg,image/png" aria-label={t(isResubmit ? "resubmitAria" : "submitAria", { name: documentLabel })} className="hidden" onChange={(e) => void handleFileChange(e)} />
      <Button type="button" variant={isResubmit ? "destructive" : "default"} size="sm" disabled={uploading} className="min-h-touch sm:min-h-control-sm" onClick={() => inputRef.current?.click()}>
        {uploading ? <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Upload className="size-3.5" aria-hidden="true" />}
        <span>{uploading ? t("uploading") : t(isResubmit ? "resubmit" : "submit")}</span>
      </Button>
    </>
  );
}
