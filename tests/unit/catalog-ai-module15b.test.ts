import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { processCatalogFromEmailClassification } from "@/features/emails/ai/catalog-updates";
import { classifyMatchedEmail } from "@/features/emails/ai/classifier";
import type { EmailClassificationOutput } from "@/features/emails/ai/schemas";
import { createFakeLanguageModel } from "@/lib/ai";

interface SuggestionRow {
  id: string;
  entity_type: string;
  entity_id: string;
  field: string;
  old_value: unknown;
  new_value: unknown;
  new_value_hash: string;
  status: string;
  times_seen: number;
  source_email_ids: string[];
}

function makeInMemoryCatalogSupabase(
  programs: Array<{ id: string; university_id: string; name: string; is_free: boolean; fee_amount: number | null; fee_currency: string | null }> = [],
) {
  const university = {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    name: "Université de Bordeaux",
    country_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    is_active: true,
    email_domains: ["u-bordeaux.fr"],
    application_url: null as string | null,
    language_requirement: null as string | null,
    default_fee_amount: null as number | null,
    fee_currency: null as string | null,
  };
  const contacts: Array<Record<string, unknown>> = [];
  const suggestions: SuggestionRow[] = [];
  const aiChanges: Array<Record<string, unknown>> = [];
  const activityLogs: Array<Record<string, unknown>> = [];

  return {
    contacts,
    suggestions,
    aiChanges,
    activityLogs,
    university,
    from(table: string) {
      const filters: Array<(row: Record<string, unknown>) => boolean> = [];
      let pendingUpdate: Record<string, unknown> | null = null;
      const runSelect = () => {
        const source =
          table === "universities" ? [university]
          : table === "university_programs" ? programs
          : table === "university_contacts" ? contacts
          : table === "catalog_suggestions" ? suggestions
          : [];
        return source.filter((r) => filters.every((f) => f(r as unknown as Record<string, unknown>)));
      };
      const builder = {
        select: () => builder,
        eq(col: string, val: unknown) {
          filters.push((r) => r[col] === val);
          if (pendingUpdate && table === "universities") Object.assign(university, pendingUpdate);
          if (pendingUpdate && table === "catalog_suggestions") {
            for (const s of suggestions) if (s.id === val) Object.assign(s, pendingUpdate);
          }
          return builder;
        },
        ilike: (col: string, val: string) => {
          const needle = val.replaceAll("%", "").toLowerCase();
          filters.push((r) => String(r[col] ?? "").toLowerCase().includes(needle));
          return builder;
        },
        contains: (col: string, arr: string[]) => {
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
          else if (table === "catalog_suggestions") suggestions.push(saved as unknown as SuggestionRow);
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

describe("Module 15B: Catalog extraction, auto contacts/domains, and fee suggestions", () => {
  it("extracts catalog contacts with a mock model and adds contact + new domain automatically", async () => {
    const fakeModel = createFakeLanguageModel({
      modelId: "fake/haiku",
      responses: [{
        type: "text",
        text: JSON.stringify({
          type: "info",
          confidence: 0.94,
          hasDoubt: false,
          summary: "Le bureau des admissions internationales confirme les contacts.",
          urgency: "normal",
          language: "fr",
          extracted: { universityName: "Université de Bordeaux", programName: null, amountMinor: null, currency: null, deadline: null, documentsList: [], referenceNumber: null },
          proposedChanges: [],
          catalog: {
            senderOffice: "Service des admissions internationales",
            contactPersonName: "Claire Martin",
            contactRole: "Responsable admissions",
            contactEmails: ["admissions@admissions.u-bordeaux.fr"],
            contactPhones: ["+33 5 40 00 11 22"],
            emailDomain: "admissions.u-bordeaux.fr",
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
        }),
      }],
    });

    const classified = await classifyMatchedEmail({
      context: {
        emailId: "email-contact-1",
        sender: "admissions@admissions.u-bordeaux.fr",
        senderName: "Claire Martin",
        receivedAt: "2026-12-19T00:00:00Z",
        subject: "Contact admissions",
        bodyText: "Bonjour, contactez Claire Martin au +33 5 40 00 11 22.",
        isRestricted: false,
        studentFirstName: "Nour",
        hasVisaFile: false,
        applications: [{ id: "app-1", universityName: "Université de Bordeaux", programName: null, status: "submitted" }],
      },
      fastModelOverride: fakeModel,
      skipBudgetCheck: true,
    });

    const db = makeInMemoryCatalogSupabase();
    await processCatalogFromEmailClassification({
      admin: db as unknown as Parameters<typeof processCatalogFromEmailClassification>[0]["admin"],
      emailId: "email-contact-1",
      studentId: "stu-1",
      sender: "admissions@admissions.u-bordeaux.fr",
      defaultApplicationId: "app-1",
      applications: [{ id: "app-1", universityId: db.university.id, universityName: db.university.name }],
      classification: classified.classification,
      modelUsed: classified.modelUsed,
    });

    expect(db.contacts).toHaveLength(1);
    expect(db.contacts[0]).toMatchObject({
      email: "admissions@admissions.u-bordeaux.fr",
      office: "Service des admissions internationales",
      person_name: "Claire Martin",
      created_by_ai: true,
      source_email_id: "email-contact-1",
    });
    expect(db.university.email_domains).toContain("admissions.u-bordeaux.fr");
    expect(db.aiChanges).toHaveLength(2);
    expect(db.activityLogs[0]).toMatchObject({ details: expect.objectContaining({ by_ai: true }) });
  });

  it("turns catalog fees into pending/conflict suggestions, dedupes repeats (times_seen=2), honors refused, and ignores student discounts", async () => {
    const progId = "pppppppp-pppp-4ppp-8ppp-pppppppppppp";
    const db = makeInMemoryCatalogSupabase([
      { id: progId, university_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "Master IA", is_free: false, fee_amount: 10000, fee_currency: "EUR" },
    ]);

    const makeCls = (feeAmountMinor: number | null, feeIsStudentSpecific: boolean): EmailClassificationOutput => ({
      type: "payment_requested",
      confidence: 0.9,
      hasDoubt: false,
      summary: "Frais demandés",
      urgency: "normal",
      language: "fr",
      extracted: { universityName: "Université de Bordeaux", programName: "Master IA", amountMinor: feeAmountMinor, currency: "EUR", deadline: null, documentsList: [], referenceNumber: null },
      proposedChanges: [],
      catalog: {
        senderOffice: null,
        contactPersonName: null,
        contactRole: null,
        contactEmails: [],
        contactPhones: [],
        emailDomain: null,
        applicationUrl: null,
        deadlines: [],
        feeAmountMinor,
        feeCurrency: feeAmountMinor !== null ? "EUR" : null,
        feeProgramName: "Master IA",
        feeIsStudentSpecific,
        requiredDocuments: [],
        languageLevel: null,
        programs: [],
        visaRules: null,
      },
    });

    const ctxArgs = {
      admin: db as unknown as Parameters<typeof processCatalogFromEmailClassification>[0]["admin"],
      studentId: "stu-1",
      sender: "scolarite@u-bordeaux.fr",
      defaultApplicationId: "app-1",
      applications: [{ id: "app-1", universityId: db.university.id, universityName: db.university.name }],
      modelUsed: "fake/haiku",
    };

    await processCatalogFromEmailClassification({ ...ctxArgs, emailId: "e-1", classification: makeCls(15000, false) });
    expect(db.suggestions).toHaveLength(1);
    expect(db.suggestions[0].status).toBe("conflict");
    expect(db.suggestions[0].times_seen).toBe(1);

    await processCatalogFromEmailClassification({ ...ctxArgs, emailId: "e-2", classification: makeCls(15000, false) });
    expect(db.suggestions).toHaveLength(1);
    expect(db.suggestions[0].times_seen).toBe(2);
    expect(db.suggestions[0].source_email_ids).toEqual(["e-1", "e-2"]);

    db.suggestions[0].status = "refused";
    await processCatalogFromEmailClassification({ ...ctxArgs, emailId: "e-3", classification: makeCls(15000, false) });
    expect(db.suggestions).toHaveLength(1);
    expect(db.suggestions[0].times_seen).toBe(2);

    await processCatalogFromEmailClassification({ ...ctxArgs, emailId: "e-4", classification: makeCls(4500, true) });
    expect(db.suggestions).toHaveLength(1);
  });
});
