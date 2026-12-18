import "server-only";
import { AiSensitiveDataError } from "./errors";

/**
 * Document type codes marked as financial/sensitive under Rule 22.
 * Never transmitted to any AI model.
 */
export const SENSITIVE_DOCUMENT_CODES = new Set([
  "income_declaration",
  "bank_statement",
  "blocked_account",
  "scholarship_letter",
  "financial_guarantee",
  "financial_proof",
  "tax_notice",
]);

const FORBIDDEN_CREDENTIAL_KEYS = new Set([
  "encrypted_password",
  "encryptedPassword",
  "auth_tag",
  "authTag",
  "applicationEmailPassword",
  "application_email_password",
  "credentialsPassword",
  "credentials_password",
  "studentCredentials",
  "student_credentials",
  "photo_path",
  "photoPath",
  "photoUrl",
  "photo_url",
]);

const SECRET_ENV_NAMES = [
  "ANTHROPIC_API_KEY",
  "GROQ_API_KEY",
  "SUPABASE_SECRET_KEY",
  "CREDENTIALS_ENCRYPTION_KEY",
  "CRON_SECRET",
  "INBOX_APP_PASSWORD",
];

export interface AiDocumentMetadata {
  code?: string | null;
  documentTypeCode?: string | null;
  isSensitive?: boolean | null;
  is_sensitive?: boolean | null;
  storagePath?: string | null;
  storage_path?: string | null;
}

export interface AiGuardPayload {
  documents?: AiDocumentMetadata[];
  isRestricted?: boolean;
  is_restricted?: boolean;
  data?: unknown;
}

function isSensitiveDocument(doc: AiDocumentMetadata): boolean {
  if (doc.isSensitive === true || doc.is_sensitive === true) return true;
  const code = (doc.code ?? doc.documentTypeCode ?? "").trim().toLowerCase();
  if (code && SENSITIVE_DOCUMENT_CODES.has(code)) return true;
  const pathVal = doc.storagePath ?? doc.storage_path ?? "";
  return pathVal.includes("/fees/") || pathVal.includes("/photo/");
}

function collectActiveEnvSecrets(): string[] {
  const secrets: string[] = [];
  for (const name of SECRET_ENV_NAMES) {
    const val = process.env[name]?.trim();
    if (val && val.length >= 16) secrets.push(val);
  }
  return secrets;
}

function scanObjectForSecrets(
  value: unknown,
  secrets: string[],
  seen = new Set<unknown>(),
): void {
  if (value === null || value === undefined) return;
  if (typeof value === "string") {
    for (const s of secrets) {
      if (value.includes(s)) throw new AiSensitiveDataError("server secret value detected");
    }
    return;
  }
  if (typeof value !== "object") return;
  if (seen.has(value)) return;
  seen.add(value);
  if (Array.isArray(value)) {
    for (const item of value) scanObjectForSecrets(item, secrets, seen);
    return;
  }
  scanRecordEntries(value as Record<string, unknown>, secrets, seen);
}

function scanRecordEntries(
  record: Record<string, unknown>,
  secrets: string[],
  seen: Set<unknown>,
): void {
  if (record.isSensitive === true || record.is_sensitive === true) {
    throw new AiSensitiveDataError("sensitive document object");
  }
  if (record.isRestricted === true || record.is_restricted === true) {
    throw new AiSensitiveDataError("restricted email or verification message");
  }
  for (const [key, val] of Object.entries(record)) {
    if (FORBIDDEN_CREDENTIAL_KEYS.has(key) && val !== undefined && val !== null) {
      throw new AiSensitiveDataError(`credential field "${key}"`);
    }
    scanObjectForSecrets(val, secrets, seen);
  }
}

export function filterSafeDocumentsForAi<T extends AiDocumentMetadata>(docs: readonly T[]): T[] {
  return docs.filter((doc) => !isSensitiveDocument(doc));
}

/**
 * Rule 22 guard: every AI invocation must pass through this function before calling a model.
 * Rejects financial (is_sensitive) documents, restricted emails, credentials, and server secrets.
 */
export function assertSafeForAi(payload: AiGuardPayload): void {
  if (payload.isRestricted === true || payload.is_restricted === true) {
    throw new AiSensitiveDataError("restricted email cannot be sent to AI");
  }
  if (payload.documents?.some(isSensitiveDocument)) {
    throw new AiSensitiveDataError("financial or is_sensitive document cannot be sent to AI");
  }
  const secrets = collectActiveEnvSecrets();
  scanObjectForSecrets(payload.data, secrets);
}
