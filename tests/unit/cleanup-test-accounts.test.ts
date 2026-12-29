import { describe, expect, it } from "vitest";
import {
  PROTECTED_PERMANENT_ACCOUNTS,
  isCandidateTestEmail,
  isProtectedPermanentAccount,
  shouldDeleteAccount,
} from "../../scripts/lib/test-account-rules";

describe("cleanup-test-accounts safety rules", () => {
  it("protects all 5 permanent demo employees and the owner admin account", () => {
    expect(PROTECTED_PERMANENT_ACCOUNTS).toHaveLength(6);
    for (const acc of PROTECTED_PERMANENT_ACCOUNTS) {
      expect(isProtectedPermanentAccount({ id: acc.id, email: acc.email })).toBe(true);
      expect(
        shouldDeleteAccount({
          id: acc.id,
          email: acc.email,
          role: "employee",
          fullName: acc.label,
        }),
      ).toBe(false);
    }
  });

  it("keeps a permanent demo employee even when promoted to admin or renamed", () => {
    const amira = PROTECTED_PERMANENT_ACCOUNTS.find((a) =>
      a.email.startsWith("e2e-app-emp-"),
    )!;
    // Promoted to admin with original name
    expect(
      shouldDeleteAccount({
        id: amira.id,
        email: amira.email,
        role: "admin",
        fullName: "Amira Ben Salah",
      }),
    ).toBe(false);
    // Promoted to admin AND name contains Admin / E2E / digits
    expect(
      shouldDeleteAccount({
        id: amira.id,
        email: amira.email,
        role: "admin",
        fullName: "Admin E2E 123",
      }),
    ).toBe(false);
    // Matched by email alone (case-insensitive) or by ID alone
    expect(
      shouldDeleteAccount({
        id: "00000000-0000-4000-8000-000000000999",
        email: amira.email.toUpperCase(),
        role: "admin",
      }),
    ).toBe(false);
    expect(
      shouldDeleteAccount({
        id: amira.id.toUpperCase(),
        email: "e2e-renamed-1799999999999@example.com",
        role: "admin",
      }),
    ).toBe(false);
  });

  it("deletes only unprotected test addresses carrying a 13-digit run number", () => {
    expect(
      shouldDeleteAccount({
        id: "11111111-1111-4111-8111-111111111111",
        email: "e2e-cfg-admin-1798500111222@example.com",
        role: "admin",
        fullName: "Marie Laurent",
      }),
    ).toBe(true);

    expect(
      shouldDeleteAccount({
        id: "22222222-2222-4222-8222-222222222222",
        email: "rls-mod6-emp1-1798500111222@example.com",
        role: "employee",
        fullName: "Karim Mansour",
      }),
    ).toBe(true);

    expect(
      shouldDeleteAccount({
        id: "33333333-3333-4333-8333-333333333333",
        email: "zz-test-rls-emp1-1798500111222@example.com",
        role: "employee",
        fullName: "Test Employee",
      }),
    ).toBe(true);

    // Rejects accounts without a 13-digit run number or real domains
    expect(
      shouldDeleteAccount({
        id: "44444444-4444-4444-8444-444444444444",
        email: "e2e-demo-employee@example.com",
        role: "admin",
      }),
    ).toBe(false);
    expect(
      shouldDeleteAccount({
        id: "55555555-5555-4555-8555-555555555555",
        email: "e2e-short-12345@example.com",
        role: "admin",
      }),
    ).toBe(false);
    expect(
      shouldDeleteAccount({
        id: "66666666-6666-4666-8666-666666666666",
        email: "amira.bensalah@gts-agency.tn",
        role: "admin",
      }),
    ).toBe(false);
    expect(isCandidateTestEmail("zz-test-e2e-1798500111222@example.com")).toBe(true);
    expect(isCandidateTestEmail("staff@gts-agency.tn")).toBe(false);
  });
});
