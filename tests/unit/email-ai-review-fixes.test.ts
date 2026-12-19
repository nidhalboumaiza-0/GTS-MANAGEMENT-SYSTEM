import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { classifyPendingMatchedEmails } from "@/features/emails/ai/classify-job";
import {
  normalizeSafeProposedChanges,
  resolveCertainApplication,
  shouldAutoApplyClassification,
} from "@/features/emails/ai/normalize-proposals";
import { AI_MAX_ATTEMPTS, type EmailClassificationOutput } from "@/features/emails/ai/schemas";

const THREE_APPS = [
  { id: "11111111-1111-4111-8111-111111111111", universityName: "Université de Bordeaux", status: "submitted" },
  { id: "22222222-2222-4222-8222-222222222222", universityName: "Université de Lyon", status: "submitted" },
  { id: "33333333-3333-4333-8333-333333333333", universityName: "Politecnico di Torino", status: "submitted" },
];

function buildClassification(overrides: Partial<EmailClassificationOutput> = {}): EmailClassificationOutput {
  return {
    type: "acceptance",
    confidence: 0.95,
    hasDoubt: false,
    summary: "Décision favorable reçue.",
    urgency: "high",
    language: "fr",
    extracted: {
      universityName: null,
      programName: null,
      amountMinor: null,
      currency: null,
      deadline: null,
      documentsList: [],
      referenceNumber: null,
    },
    proposedChanges: [],
    ...overrides,
  };
}

describe("Module 15 review fixes: unambiguous matching and retry cap", () => {
  it("never falls back to applications[0] when 3 apps exist with no match and blocks auto status apply", () => {
    const cls = buildClassification({
      proposedChanges: [{
        kind: "application_status",
        applicationId: THREE_APPS[0].id, // guessed by AI -> must be ignored!
        targetStatus: "accepted",
        title: null,
        dueDate: null,
        documentCodes: [],
        amountMinor: null,
        currency: null,
        note: null,
      }],
    });

    const proposals = normalizeSafeProposedChanges({
      classification: cls,
      applications: THREE_APPS,
      defaultApplicationId: null,
      hasVisaFile: false,
    });

    expect(proposals[0]).toMatchObject({ kind: "application_status", applicationId: null, targetStatus: "accepted" });
    expect(shouldAutoApplyClassification(cls, proposals)).toBe(false);
  });

  it("auto-applies status when student has exactly 1 application or extracted university name matches exactly one", () => {
    const oneAppCls = buildClassification();
    const oneAppProposals = normalizeSafeProposedChanges({
      classification: oneAppCls,
      applications: [THREE_APPS[1]],
      defaultApplicationId: null,
      hasVisaFile: false,
    });
    expect(oneAppProposals[0]).toMatchObject({ kind: "application_status", applicationId: THREE_APPS[1].id, targetStatus: "accepted" });
    expect(shouldAutoApplyClassification(oneAppCls, oneAppProposals)).toBe(true);

    const exactNameCls = buildClassification({
      extracted: { universityName: "Torino", programName: null, amountMinor: null, currency: null, deadline: null, documentsList: [], referenceNumber: null },
    });
    const exactNameProposals = normalizeSafeProposedChanges({
      classification: exactNameCls,
      applications: THREE_APPS,
      defaultApplicationId: null,
      hasVisaFile: false,
    });
    expect(exactNameProposals[0]).toMatchObject({ kind: "application_status", applicationId: THREE_APPS[2].id, targetStatus: "accepted" });
    expect(shouldAutoApplyClassification(exactNameCls, exactNameProposals)).toBe(true);

    // Ambiguous substring matching multiple universities ("Université") -> drops certainty
    expect(resolveCertainApplication(THREE_APPS, null, "Université")).toBeNull();
  });

  it("still creates tasks without an application when documents are requested", () => {
    const docCls = buildClassification({
      type: "documents_requested",
      extracted: { universityName: null, programName: null, amountMinor: null, currency: null, deadline: "2027-05-01", documentsList: ["Passeport"], referenceNumber: null },
    });
    const proposals = normalizeSafeProposedChanges({
      classification: docCls,
      applications: THREE_APPS,
      defaultApplicationId: null,
      hasVisaFile: false,
    });
    expect(proposals[0]).toMatchObject({ kind: "task_documents", applicationId: null });
    expect(shouldAutoApplyClassification(docCls, proposals)).toBe(true);
  });

  it("stops calling the model once an email fails AI_MAX_ATTEMPTS (3) times", async () => {
    const emailRow = {
      id: "email-fail-cap",
      student_id: "stu-1",
      application_id: null,
      sender: "admissions@univ.test",
      sender_name: null,
      subject: "Failing email",
      body_text: "Corrupted body",
      received_at: "2027-02-01T10:00:00Z",
      is_restricted: false,
      ai_attempts: 0,
      ai_status: "pending",
      review_status: null as string | null,
      last_error: null as string | null,
    };

    const notificationsInserted: Array<Record<string, unknown>> = [];
    let modelCalls = 0;

    const crashingModel = new MockLanguageModelV4({
      provider: "anthropic-fake",
      modelId: "fake/crash",
      doGenerate: async () => {
        modelCalls += 1;
        throw new Error("Simulated model failure");
      },
    });

    const chainResult = (data: unknown) => {
      const promise = Promise.resolve({ data, error: null });
      const proxy: Record<string, unknown> = {
        then: promise.then.bind(promise),
        select: () => proxy,
        eq: () => proxy,
        not: () => proxy,
        in: () => proxy,
        lt: () => proxy,
        or: () => proxy,
        order: () => proxy,
        limit: () => proxy,
        single: async () => ({ data, error: null }),
        maybeSingle: async () => ({ data, error: null }),
      };
      return proxy;
    };

    const mockSupabase = {
      rpc: async () => ({
        data: { month_start: "2027-02-01T00:00:00Z", budget_usd: 25, spent_usd: 0, calls_count: 0 },
        error: null,
      }),
      from: (table: string) => ({
        select: () => {
          if (table === "emails") {
            const pending =
              (emailRow.ai_status === "pending" || emailRow.ai_status === "failed") &&
              emailRow.ai_attempts < AI_MAX_ATTEMPTS &&
              emailRow.review_status !== "confirmed" &&
              emailRow.review_status !== "ignored";
            return chainResult(pending ? [emailRow] : []);
          }
          if (table === "students") return chainResult({ id: "stu-1", first_name: "Nour", last_name: "Ben Ali", assigned_to: "emp-1" });
          if (table === "profiles") return chainResult([{ id: "admin-1", is_active: true }]);
          return chainResult([]);
        },
        update: (patch: Record<string, unknown>) => ({
          eq: async () => {
            Object.assign(emailRow, patch);
            return { error: null };
          },
        }),
        upsert: (rows: Array<Record<string, unknown>>) => ({
          select: async () => {
            notificationsInserted.push(...rows);
            return { data: rows.map((_, i) => ({ id: `n-${i}` })), error: null };
          },
        }),
      }),
    };

    for (let run = 0; run < 4; run += 1) {
      await classifyPendingMatchedEmails({
        admin: mockSupabase as unknown as NonNullable<Parameters<typeof classifyPendingMatchedEmails>[0]>["admin"],
        fastModelOverride: crashingModel,
      });
    }

    expect(modelCalls).toBe(AI_MAX_ATTEMPTS);
    expect(emailRow.ai_attempts).toBe(AI_MAX_ATTEMPTS);
    expect(emailRow.ai_status).toBe("failed_final");
    expect(emailRow.review_status).toBe("to_check");
    expect(emailRow.last_error).toContain("Simulated model failure");
    expect(notificationsInserted.some((n) => n.dedupe_key === "email:email-fail-cap:failed_final")).toBe(true);
  });
});
