export type DocumentChecklistStatus =
  | "missing"
  | "received"
  | "to_translate"
  | "translated"
  | "validated"
  | "rejected";

export type DocumentFileKind = "original" | "translation";

export type ChecklistTargetStatus = "validated" | "to_translate" | "rejected";

export type StudentFileStatus = "open" | "completed" | "archived";

export type StudentFileKind = "application" | "visa" | "scholarship";

export type DocumentOrigin =
  | "base"
  | "country_level"
  | "visa"
  | "scholarship"
  | "university"
  | "manual";

export interface DocumentTypeOption {
  id: string;
  code: string;
  name: string;
  onePerYear: boolean;
  isSensitive: boolean;
}

export interface DocumentReuseSource {
  sourceDocumentId: string;
  sourceFileId: string;
  sourceFileKind: StudentFileKind;
  fileCount: number;
}

export interface OnePerYearTypeOption {
  id: string;
  code: string;
  name: string;
}

export interface DocumentFileItem {
  id: string;
  studentDocumentId: string;
  studentId: string;
  kind: DocumentFileKind;
  originalName: string | null;
  storagePath: string;
  mimeType: string;
  size: number;
  uploadedById: string | null;
  uploadedByName: string;
  uploadedByStudent?: boolean;
  reusedFromFileId?: string | null;
  createdAt: string;
}

export interface ChecklistDocumentItem {
  id: string;
  studentId: string;
  studentFileId?: string | null;
  documentTypeId: string;
  documentCode: string;
  documentName: string;
  yearLabel?: string | null;
  onePerYear?: boolean;
  isSensitive?: boolean;
  isRequired: boolean;
  needsTranslation: boolean;
  status: DocumentChecklistStatus;
  rejectionReason: string | null;
  statusChangedAt: string;
  note: string | null;
  origin?: DocumentOrigin;
  manualOverride?: boolean;
  excludedAt?: string | null;
  excludedById?: string | null;
  excludedByName?: string | null;
  excludedReason?: string | null;
  files: DocumentFileItem[];
  reusableFrom?: DocumentReuseSource | null;
}

export interface ChecklistGroup {
  status: DocumentChecklistStatus;
  items: ChecklistDocumentItem[];
}

export type DocumentActionErrorKey =
  | "invalidInput"
  | "forbiddenEdit"
  | "notFound"
  | "invalidTransition"
  | "missingOriginalFile"
  | "missingTranslationFile"
  | "rejectionReasonRequired"
  | "exclusionReasonRequired"
  | "hasFilesCannotDelete"
  | "requiredCannotDelete"
  | "adminRequired"
  | "unsupportedFileType"
  | "heicNotSupported"
  | "fileTooLarge"
  | "storageError"
  | "actionFailed";

export interface PrepareUploadResult {
  ok?: boolean;
  errorKey?: DocumentActionErrorKey;
  signedUrl?: string;
  storagePath?: string;
}

export interface FinalizeUploadResult {
  ok?: boolean;
  errorKey?: DocumentActionErrorKey;
  fileId?: string;
}

export interface DocumentMutationResult {
  ok?: boolean;
  errorKey?: DocumentActionErrorKey;
}

export interface SignedAccessResult {
  ok?: boolean;
  errorKey?: DocumentActionErrorKey;
  signedUrl?: string;
  mimeType?: string;
  fileName?: string;
}
