export interface ProtectedPermanentAccount {
  readonly id: string;
  readonly email: string;
  readonly label: string;
}

export const PROTECTED_PERMANENT_ACCOUNTS: readonly ProtectedPermanentAccount[] = [
  {
    id: "2f08c706-629b-4dd8-a1cf-d6a5dfa0ea28",
    email: "your-email@example.com",
    label: "Owner Admin",
  },
  {
    id: "9b102938-f9a2-47a4-9750-cb2698b5eac0",
    email: "e2e-app-emp-1797581133952@example.com",
    label: "Amira Ben Salah (Permanent Demo Employee 1)",
  },
  {
    id: "db785e29-e3f8-4bd2-8eba-5543af68a3eb",
    email: "e2e-cfg-emp-1797548075769@example.com",
    label: "Rania Mansouri (Permanent Demo Employee 2)",
  },
  {
    id: "846c1995-a705-4f94-b1c2-79300a53837f",
    email: "e2e-doc-emp-1797585694253@example.com",
    label: "Youssef Trabelsi (Permanent Demo Employee 3)",
  },
  {
    id: "94fd163d-50e9-41aa-a143-0698ebcf8879",
    email: "e2e-stu-emp1-1797585910438@example.com",
    label: "Skander Gharbi (Permanent Demo Employee 4)",
  },
  {
    id: "a63277e1-66fd-41d0-98e6-cbeb5abdf602",
    email: "e2e-stu-emp2-1797585910438@example.com",
    label: "Mariem Jaziri (Permanent Demo Employee 5)",
  },
] as const;

export const PROTECTED_ACCOUNT_IDS = new Set(
  PROTECTED_PERMANENT_ACCOUNTS.map((a) => a.id.toLowerCase()),
);

export const PROTECTED_ACCOUNT_EMAILS = new Set(
  PROTECTED_PERMANENT_ACCOUNTS.map((a) => a.email.toLowerCase()),
);

/**
 * Matches only ephemeral test email addresses carrying a 13-digit run timestamp:
 * e.g. e2e-cfg-admin-1797589999999@example.com, rls-mod6-emp1-1797589999999@example.com,
 * zz-test-rls-admin-1797589999999@example.com.
 */
const EPHEMERAL_TEST_EMAIL_RE =
  /^(?:e2e|rls|zz-test|zz_test)-[a-z0-9_-]*-?\d{13}@example\.com$/i;

export function isProtectedPermanentAccount(account: {
  id?: string | null;
  email?: string | null;
}): boolean {
  const normId = (account.id ?? "").trim().toLowerCase();
  const normEmail = (account.email ?? "").trim().toLowerCase();
  if (normId && PROTECTED_ACCOUNT_IDS.has(normId)) return true;
  if (normEmail && PROTECTED_ACCOUNT_EMAILS.has(normEmail)) return true;
  return false;
}

export function isCandidateTestEmail(email: string): boolean {
  return /^(?:e2e|rls|zz-test|zz_test)-.*@example\.com$/i.test(email.trim());
}

/**
 * Decides whether a test-prefixed account may be deleted.
 * Protected permanent accounts are NEVER deletable regardless of their role (even if
 * promoted to admin) or their full_name. Only unprotected addresses carrying a 13-digit
 * run number are eligible for deletion.
 */
export function shouldDeleteAccount(account: {
  id?: string | null;
  email: string;
  role?: string | null;
  fullName?: string | null;
}): boolean {
  if (isProtectedPermanentAccount(account)) {
    return false;
  }
  return EPHEMERAL_TEST_EMAIL_RE.test(account.email.trim());
}
