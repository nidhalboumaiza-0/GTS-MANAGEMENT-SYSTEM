import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const mockRequireUser = vi.fn();
const mockCreateAdminClient = vi.fn();
vi.mock("@/lib/auth", () => ({ requireUser: (...args: unknown[]) => mockRequireUser(...args) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => mockCreateAdminClient() }));
vi.mock("@/features/emails/ai/apply-changes", () => ({
  applyEmailProposedChanges: vi.fn().mockResolvedValue({ createdDocumentTask: false }),
}));

import { acceptEmailToCheckAction, dismissEmailToCheckAction } from "@/features/emails/ai/actions";

describe("Module 15 Hardening (Section 0): application ownership & atomic idempotency", () => {
  it("rejects applicationId belonging to a different student and returns alreadyHandled on double Accept / Dismiss", async () => {
    const stuId = "11111111-1111-4111-8111-111111111111";
    const ownedAppId = "22222222-2222-4222-8222-222222222222";
    const otherAppId = "33333333-3333-4333-8333-333333333333";
    const emailId = "44444444-4444-4444-8444-444444444444";

    let currentReviewStatus = "to_check";
    mockRequireUser.mockResolvedValue({
      user: { id: "staff-1" },
      supabase: {
        rpc: vi.fn().mockResolvedValue({ data: true }),
        from(table: string) {
          return {
            select: () => ({
              eq: (_c: string, v: unknown) => ({
                maybeSingle: async () => ({
                  data: table === "emails"
                    ? { id: emailId, student_id: stuId, confidence: 0.7, model_used: "haiku", is_restricted: false }
                    : null,
                }),
                single: async () => ({ data: { first_name: "Lina", last_name: "Ben" } }),
                in: async () => ({ data: v === stuId ? [{ id: ownedAppId }] : [] }),
              }),
            }),
          };
        },
      },
    });
    mockCreateAdminClient.mockReturnValue({
      from(table: string) {
        return {
          select: () => ({ eq: () => ({ single: async () => ({ data: { first_name: "Lina", last_name: "Ben" } }) }) }),
          insert: async () => ({ error: null }),
          update: (patch: { review_status: string }) => ({
            eq: () => ({
              eq: (_c2: string, expected: string) => ({
                select: () => ({
                  maybeSingle: async () => {
                    if (table === "emails" && currentReviewStatus === expected) {
                      currentReviewStatus = patch.review_status;
                      return { data: { id: emailId } };
                    }
                    return { data: null };
                  },
                }),
              }),
            }),
          }),
        };
      },
    });

    const change = {
      kind: "application_status" as const,
      applicationId: otherAppId,
      targetStatus: "accepted" as const,
      title: null,
      dueDate: null,
      documentCodes: [],
      amountMinor: null,
      currency: null,
      note: null,
    };

    const crossStudent = await acceptEmailToCheckAction({ emailId, locale: "fr", changes: [change] });
    expect(crossStudent.errorKey).toBe("invalidInput");

    const firstAccept = await acceptEmailToCheckAction({
      emailId,
      locale: "fr",
      changes: [{ ...change, applicationId: ownedAppId }],
    });
    expect(firstAccept).toEqual({});

    const secondAccept = await acceptEmailToCheckAction({
      emailId,
      locale: "fr",
      changes: [{ ...change, applicationId: ownedAppId }],
    });
    expect(secondAccept.errorKey).toBe("alreadyHandled");

    const afterAcceptDismiss = await dismissEmailToCheckAction({ emailId, locale: "fr", reason: "dup" });
    expect(afterAcceptDismiss.errorKey).toBe("alreadyHandled");
  });
});
