import { z } from "zod";
import { routing } from "@/i18n/routing";
import type {
  ChecklistDocumentItem,
  ChecklistGroup,
  DocumentChecklistStatus,
  DocumentFileKind,
} from "./types";

export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;
export const DOCUMENT_SIGNED_URL_TTL_SECONDS = 60;
export const DOCUMENT_INPUT_ACCEPT = "image/jpeg,image/png,application/pdf";
export const DOCUMENT_ACCEPTED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "application/pdf",
] as const;

export const CHECKLIST_GROUP_ORDER: readonly DocumentChecklistStatus[] = [
  "missing",
  "rejected",
  "to_translate",
  "received",
  "translated",
  "validated",
];

const localeEnum = z.enum(routing.locales);
const extEnum = z.enum(["pdf", "jpg", "jpeg", "png"]);
const mimeEnum = z.enum(["application/pdf", "image/jpeg", "image/png"]);
const kindEnum = z.enum(["original", "translation"]);

export const STUDENT_FILE_PATH_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|jpe?g|png)$/i;

export const prepareUploadSchema = z.object({
  studentDocumentId: z.string().uuid(),
  ext: extEnum,
  mimeType: mimeEnum,
  size: z.number().int().positive().max(DOCUMENT_MAX_BYTES),
  locale: localeEnum,
});

export const finalizeUploadSchema = z.object({
  studentDocumentId: z.string().uuid(),
  kind: kindEnum,
  originalName: z.string().trim().min(1).max(255),
  storagePath: z.string().regex(STUDENT_FILE_PATH_REGEX),
  mimeType: mimeEnum,
  size: z.number().int().positive().max(DOCUMENT_MAX_BYTES),
  replaceFileId: z.string().uuid().optional(),
  locale: localeEnum,
});

export const removeFileSchema = z.object({
  fileId: z.string().uuid(),
  locale: localeEnum,
});

export const updateDocumentStatusSchema = z
  .object({
    studentDocumentId: z.string().uuid(),
    targetStatus: z.enum(["validated", "to_translate", "rejected"]),
    rejectionReason: z.string().trim().max(500).optional(),
    rejectionVisibleToStudent: z.boolean().optional(),
    locale: localeEnum,
  })
  .superRefine((val, ctx) => {
    if (
      val.targetStatus === "rejected" &&
      (!val.rejectionReason || val.rejectionReason.trim().length === 0)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["rejectionReason"],
        message: "rejectionReasonRequired",
      });
    }
  });

export const signedAccessSchema = z.object({
  fileId: z.string().uuid(),
  mode: z.enum(["preview", "download"]),
  locale: localeEnum,
});

export const reuseDocumentFilesSchema = z.object({
  targetStudentDocumentId: z.string().uuid(),
  sourceStudentDocumentId: z.string().uuid(),
  locale: localeEnum,
});

export const addYearlyDocumentSchema = z.object({
  studentFileId: z.string().uuid(),
  documentTypeId: z.string().uuid(),
  yearLabel: z.string().trim().min(1).max(40),
  locale: localeEnum,
});

export interface ClientFileClassification {
  ok: true;
  kind: "pdf" | "image";
  mimeType: "application/pdf" | "image/jpeg" | "image/png";
  ext: "pdf" | "jpg" | "png";
}

export interface ClientFileRejection {
  ok: false;
  errorKey: "heicNotSupported" | "unsupportedFileType" | "fileTooLarge";
}

const HEIC_MIME_TYPES = new Set([
  "image/heic",
  "image/heif",
  "image/heic-sequence",
  "image/heif-sequence",
]);

export function isHeicFile(file: { name: string; type: string }): boolean {
  const mime = file.type.trim().toLowerCase();
  return HEIC_MIME_TYPES.has(mime) || /\.(heic|heif)$/i.test(file.name.trim());
}

export function classifyClientFile(file: {
  name: string;
  type: string;
  size: number;
}): ClientFileClassification | ClientFileRejection {
  if (isHeicFile(file)) {
    return { ok: false, errorKey: "heicNotSupported" };
  }
  const mime = file.type.trim().toLowerCase();
  const lowerName = file.name.trim().toLowerCase();

  if (mime === "application/pdf" || lowerName.endsWith(".pdf")) {
    if (file.size <= 0 || file.size > DOCUMENT_MAX_BYTES) {
      return { ok: false, errorKey: "fileTooLarge" };
    }
    return { ok: true, kind: "pdf", mimeType: "application/pdf", ext: "pdf" };
  }
  if (mime === "image/jpeg" || /\.(jpe?g)$/i.test(lowerName)) {
    return { ok: true, kind: "image", mimeType: "image/jpeg", ext: "jpg" };
  }
  if (mime === "image/png" || lowerName.endsWith(".png")) {
    return { ok: true, kind: "image", mimeType: "image/png", ext: "png" };
  }
  return { ok: false, errorKey: "unsupportedFileType" };
}

export interface DocumentAllowedActions {
  canValidate: boolean;
  canMarkToTranslate: boolean;
  canReject: boolean;
  missingTranslationToValidate: boolean;
}

export function getAllowedStatusActions(
  item: Pick<ChecklistDocumentItem, "status" | "needsTranslation" | "files">,
): DocumentAllowedActions {
  const hasTranslation = item.files.some((f) => f.kind === "translation");
  const canMarkToTranslate = item.status === "received" && item.needsTranslation;
  const canReject =
    item.status === "received" ||
    item.status === "translated" ||
    item.status === "validated";
  const readyForDirectValidation =
    item.status === "received" && !item.needsTranslation;
  const readyAfterTranslation =
    item.status === "translated" && (!item.needsTranslation || hasTranslation);

  return {
    canValidate: readyForDirectValidation || readyAfterTranslation,
    canMarkToTranslate,
    canReject,
    missingTranslationToValidate:
      (item.status === "to_translate" || item.status === "received") &&
      item.needsTranslation &&
      !hasTranslation,
  };
}

export function groupChecklistItems(
  items: ChecklistDocumentItem[],
): ChecklistGroup[] {
  const buckets = new Map<DocumentChecklistStatus, ChecklistDocumentItem[]>();
  for (const status of CHECKLIST_GROUP_ORDER) {
    buckets.set(status, []);
  }
  for (const item of items) {
    buckets.get(item.status)?.push(item);
  }
  return CHECKLIST_GROUP_ORDER.map((status) => ({
    status,
    items: buckets.get(status) ?? [],
  })).filter((group) => group.items.length > 0);
}

export function sanitizeOriginalFileName(rawName: string): string {
  const baseName = rawName.split(/[\\/]/).pop() ?? rawName;
  const cleaned = baseName
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || cleaned === "." || cleaned === "..") {
    return "document";
  }
  return cleaned.slice(0, 255);
}

function matchesMimeExtension(fileName: string, mimeType: string): boolean {
  if (mimeType === "application/pdf") return /\.pdf$/i.test(fileName);
  if (mimeType === "image/png") return /\.png$/i.test(fileName);
  return /\.jpe?g$/i.test(fileName);
}

export function buildSuggestedDownloadName(
  documentCode: string,
  kind: DocumentFileKind,
  mimeType: string,
  originalName?: string | null,
): string {
  const ext =
    mimeType === "application/pdf"
      ? "pdf"
      : mimeType === "image/png"
        ? "png"
        : "jpg";
  if (originalName && originalName.trim().length > 0) {
    const clean = sanitizeOriginalFileName(originalName);
    if (matchesMimeExtension(clean, mimeType)) return clean;
    const stem = clean.replace(/\.[^.]+$/, "").trim() || "document";
    return `${stem}.${ext}`.slice(0, 255);
  }
  const safeCode =
    documentCode.replace(/[^a-z0-9_-]/gi, "-").toLowerCase() || "document";
  return `${safeCode}-${kind}.${ext}`;
}
