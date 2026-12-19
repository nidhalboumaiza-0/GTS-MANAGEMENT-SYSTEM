import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { isOrganizationalDomain } from "@/features/emails/ai/catalog-university-match";
import { processCatalogFromEmailClassification } from "@/features/emails/ai/catalog-updates";
import type { EmailClassificationOutput } from "@/features/emails/ai/schemas";

interface MockUni {
  id: string;
  name: string;
  country_id: string;
  is_active: boolean;
  email_domains: string[];
  application_url: string | null;
  language_requirement: string | null;
  default_fee_amount: number | null;
  fee_currency: string | null;
}

function makeMultiUniMockDb(universities: MockUni[], studentRow: { email?: string | null; application_email?: string | null } = {}) {
  const contacts: Array<Record<string, unknown>> = [];
  const suggestions: Array<Record<string, unknown>> = [];
  const aiChanges: Array<Record<string, unknown>> = [];
  const activityLogs: Array<Record<string, unknown>> = [];

  return {
    universities,
    contacts,
    suggestions,
    aiChanges,
    activityLogs,
    from(table: string) {
      const filters: Array<(r: Record<string, unknown>) => boolean> = [];
      let pendingUpdate: Record<string, unknown> | null = null;
      const runSelect = () => {
        if (table === "students") return [{ id: "stu-1", email: studentRow.email ?? null, application_email: studentRow.application_email ?? null }];
        const src = table === "universities" ? universities : table === "university_contacts" ? contacts : table === "catalog_suggestions" ? suggestions : [];
        return src.filter((r) => filters.every((f) => f(r as Record<string, unknown>)));
      };
      const builder = {
        select: () => builder,
        eq(col: string, val: unknown) {
          filters.push((r) => r[col] === val);
          if (pendingUpdate && table === "universities") {
            for (const u of universities) if (u.id === val) Object.assign(u, pendingUpdate);
          }
          if (pendingUpdate && table === "catalog_suggestions") {
            for (const s of suggestions) if (s.id === val) Object.assign(s, pendingUpdate);
          }
          return builder;
        },
        ilike(col: string, val: string) {
          const needle = val.replaceAll("%", "").toLowerCase();
          filters.push((r) => String(r[col] ?? "").toLowerCase().includes(needle));
          return builder;
        },
        contains(col: string, arr: string[]) {
          filters.push((r) => Array.isArray(r[col]) && arr.every((x) => (r[col] as string[]).includes(x)));
          return builder;
        },
        not: () => builder,
        limit: () => builder,
        maybeSingle: () => Promise.resolve({ data: runSelect()[0] ?? null, error: null }),
        single: () => Promise.resolve({ data: runSelect()[0] ?? null, error: null }),
        then: (resolve: (res: { data: unknown[]; error: null }) => void) => resolve({ data: runSelect(), error: null }),
        update: (patch: Record<string, unknown>) => {
          pendingUpdate = patch;
          return builder;
        },
        insert(row: Record<string, unknown>) {
          const saved = { id: `${table}-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`, ...row };
          if (table === "university_contacts") contacts.push(saved);
          else if (table === "catalog_suggestions") suggestions.push(saved);
          else if (table === "email_ai_changes") aiChanges.push(saved);
          else if (table === "activity_log") activityLogs.push(saved);
          return {
            select: () => ({ single: () => Promise.resolve({ data: saved, error: null }) }),
            then: (resolve: (res: { data: unknown; error: null }) => void) => resolve({ data: saved, error: null }),
          };
        },
      };
      return builder;
    },
  };
}

function makeClassification(overrides: {
  confidence?: number;
  universityName?: string | null;
  contactEmails?: string[];
  contactPhones?: string[];
  emailDomain?: string | null;
}): EmailClassificationOutput {
  return {
    type: "info",
    confidence: overrides.confidence ?? 0.95,
    hasDoubt: false,
    summary: "Information reçue.",
    urgency: "normal",
    language: "fr",
    extracted: { universityName: overrides.universityName ?? null, programName: null, amountMinor: null, currency: null, deadline: null, documentsList: [], referenceNumber: null },
    proposedChanges: [],
    catalog: {
      senderOffice: "Admissions Office",
      contactPersonName: "Agent Test",
      contactRole: "Advisor",
      contactEmails: overrides.contactEmails ?? [],
      contactPhones: overrides.contactPhones ?? [],
      emailDomain: overrides.emailDomain ?? null,
      applicationUrl: null,
      deadlines: [],
      feeAmountMinor: null,
      feeCurrency: null,
      feeProgramName: null,
      feeIsStudentSpecific: false,
      requiredDocuments: [],
      languageLevel: null,
      programs: [],
      visaRules: null,
    },
  };
}

describe("Module 15B review fix: safe automatic contacts and domains", () => {
  it("blocks ISP/country variants, INBOX_EMAIL, and *.tn domains as foreign university domains", () => {
    for (const bad of ["gmx.de", "gmx.net", "web.de", "libero.it", "orange.fr", "laposte.net", "free.fr", "wanadoo.fr", "yandex.com", "mail.ru", "aol.com", "topnet.tn", "planet.tn", "gnet.tn", "yahoo.co.uk", "hotmail.fr", "outlook.de", "live.fr", "etudiant.utm.tn", "utm.tn"]) {
      expect(isOrganizationalDomain(bad)).toBe(false);
    }
    expect(isOrganizationalDomain("u-bordeaux.fr")).toBe(true);
    expect(isOrganizationalDomain("polito.it")).toBe(true);
  });

  it("adds no domain and no contact when student forwards from @etudiant.utm.tn or from staff/inbox", async () => {
    const univB: MockUni = { id: "u-b", name: "Université de Lyon", country_id: "c-fr", is_active: true, email_domains: ["univ-lyon.fr"], application_url: null, language_requirement: null, default_fee_amount: null, fee_currency: null };
    const db = makeMultiUniMockDb([univB], { email: "sara@etudiant.utm.tn" });
    const admin = db as unknown as Parameters<typeof processCatalogFromEmailClassification>[0]["admin"];

    await processCatalogFromEmailClassification({
      admin, emailId: "e-stu", studentId: "stu-1", sender: "sara@etudiant.utm.tn",
      defaultApplicationId: "app-b", applications: [{ id: "app-b", universityId: "u-b", universityName: "Université de Lyon" }],
      classification: makeClassification({ confidence: 0.96, contactEmails: ["sara@etudiant.utm.tn"], emailDomain: "etudiant.utm.tn" }),
      modelUsed: "fake/haiku",
    });

    await processCatalogFromEmailClassification({
      admin, emailId: "e-inbox", studentId: "stu-1", sender: "dossier@gts-agency.fr",
      defaultApplicationId: "app-b", applications: [{ id: "app-b", universityId: "u-b", universityName: "Université de Lyon" }],
      classification: makeClassification({ confidence: 0.96 }),
      modelUsed: "fake/haiku",
      env: { INBOX_EMAIL: "contact@gts-agency.fr" },
    });

    expect(db.contacts).toHaveLength(0);
    expect(univB.email_domains).toEqual(["univ-lyon.fr"]);
    expect(db.suggestions).toHaveLength(0);
  });

  it("creates suggestion only when body mentions contact@other-domain.com", async () => {
    const univB: MockUni = { id: "u-b", name: "Université de Lyon", country_id: "c-fr", is_active: true, email_domains: ["univ-lyon.fr"], application_url: null, language_requirement: null, default_fee_amount: null, fee_currency: null };
    const db = makeMultiUniMockDb([univB]);

    await processCatalogFromEmailClassification({
      admin: db as unknown as Parameters<typeof processCatalogFromEmailClassification>[0]["admin"],
      emailId: "e-body", studentId: "stu-1", sender: "admissions@univ-lyon.fr",
      defaultApplicationId: "app-b", applications: [{ id: "app-b", universityId: "u-b", universityName: "Université de Lyon" }],
      classification: makeClassification({ confidence: 0.95, contactEmails: ["contact@other-domain.com"], emailDomain: "other-domain.com" }),
      modelUsed: "fake/haiku",
    });

    expect(univB.email_domains).toEqual(["univ-lyon.fr"]);
    expect(db.contacts.some((c) => c.email === "contact@other-domain.com")).toBe(false);
    expect(db.suggestions.some((s) => s.field === "contact" && (s.new_value as { email?: string }).email === "contact@other-domain.com")).toBe(true);
    expect(db.suggestions.some((s) => s.field === "email_domains" && s.new_value === "other-domain.com")).toBe(true);
  });

  it("applies nothing automatically when confidence is 0.7 (< 0.85) and creates suggestions instead", async () => {
    const univB: MockUni = { id: "u-b", name: "Université de Lyon", country_id: "c-fr", is_active: true, email_domains: [], application_url: null, language_requirement: null, default_fee_amount: null, fee_currency: null };
    const db = makeMultiUniMockDb([univB]);

    await processCatalogFromEmailClassification({
      admin: db as unknown as Parameters<typeof processCatalogFromEmailClassification>[0]["admin"],
      emailId: "e-low", studentId: "stu-1", sender: "admissions@new-lyon.fr",
      defaultApplicationId: "app-b", applications: [{ id: "app-b", universityId: "u-b", universityName: "Université de Lyon" }],
      classification: makeClassification({ confidence: 0.7, contactEmails: ["admissions@new-lyon.fr"], contactPhones: ["+33 4 72 00 00 00"] }),
      modelUsed: "fake/haiku",
    });

    expect(db.contacts).toHaveLength(0);
    expect(univB.email_domains).toEqual([]);
    expect(db.aiChanges).toHaveLength(0);
    expect(db.suggestions.some((s) => s.field === "email_domains" && s.new_value === "new-lyon.fr")).toBe(true);
    expect(db.suggestions.some((s) => s.field === "contact")).toBe(true);
  });

  it("creates conflict suggestion instead of auto-adding when domain is already owned by another university", async () => {
    const univA: MockUni = { id: "u-a", name: "Université A", country_id: "c-fr", is_active: true, email_domains: ["shared-group.fr"], application_url: null, language_requirement: null, default_fee_amount: null, fee_currency: null };
    const univB: MockUni = { id: "u-b", name: "Université B", country_id: "c-fr", is_active: true, email_domains: [], application_url: null, language_requirement: null, default_fee_amount: null, fee_currency: null };
    const db = makeMultiUniMockDb([univA, univB]);

    await processCatalogFromEmailClassification({
      admin: db as unknown as Parameters<typeof processCatalogFromEmailClassification>[0]["admin"],
      emailId: "e-shared", studentId: "stu-1", sender: "admissions@shared-group.fr",
      defaultApplicationId: "app-b", applications: [{ id: "app-b", universityId: "u-b", universityName: "Université B" }],
      classification: makeClassification({ confidence: 0.96, contactEmails: ["admissions@shared-group.fr"] }),
      modelUsed: "fake/haiku",
    });

    expect(univB.email_domains).toEqual([]);
    expect(db.contacts).toHaveLength(0);
    expect(db.suggestions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ entity_id: "u-b", field: "email_domains", new_value: "shared-group.fr", status: "conflict" }),
        expect.objectContaining({ entity_id: "u-b", field: "contact" }),
      ]),
    );
  });
});
