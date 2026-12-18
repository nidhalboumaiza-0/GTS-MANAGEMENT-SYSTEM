// Financial document sensitivity helpers (Rule 22):
// Income declarations, bank statements, blocked accounts, and scholarship letters
// are staff-only sensitive financial data and are excluded from all AI tools and exports.

export const SENSITIVE_FINANCIAL_DOCUMENT_CODES: ReadonlySet<string> = new Set([
  "income_declaration",
  "bank_statement",
  "blocked_account",
  "scholarship_letter",
]);

export interface SensitivityCheckable {
  isSensitive?: boolean;
  documentCode?: string;
}

export function isSensitiveFinancialDocument(item: SensitivityCheckable): boolean {
  if (item.isSensitive === true) return true;
  return Boolean(item.documentCode && SENSITIVE_FINANCIAL_DOCUMENT_CODES.has(item.documentCode));
}

export function excludeSensitiveDocuments<T extends SensitivityCheckable>(
  items: readonly T[],
): T[] {
  return items.filter((item) => !isSensitiveFinancialDocument(item));
}
