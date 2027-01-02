import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mockRequireUser = vi.fn();
const mockTranscribeAiAudio = vi.fn();
const mockIsSttConfigured = vi.fn(() => true);

vi.mock("@/lib/auth", () => ({
  requireUser: (...args: unknown[]) => mockRequireUser(...args),
}));

vi.mock("@/lib/ai", async () => {
  const actual = await vi.importActual<typeof import("@/lib/ai")>("@/lib/ai");
  return {
    ...actual,
    isSttConfigured: () => mockIsSttConfigured(),
    transcribeAiAudio: (...args: unknown[]) => mockTranscribeAiAudio(...args),
  };
});

import { POST as transcribePost } from "@/app/api/transcribe/route";
import { stripSensitiveFromMemory } from "@/features/assistant/chat/redact-sensitive";
import { extractUniversityDraftFromText } from "@/features/universities/ai/extract-university";
import { verifyTranslationPreservesFacts } from "@/features/universities/ai/translation-guard";
import { persistDraftExtras } from "@/features/universities/draft-extras-persistence";
import { normalizeFeeCurrency } from "@/features/universities/fee-currency";
import { universityFormSchema } from "@/features/universities/schemas";
import { createFakeLanguageModel } from "@/lib/ai/fake-model";
import type { StaffSession } from "@/lib/auth";

const WEBM_MAGIC = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b, 0x0c]);

function makeTranscribeRequest(opts: {
  origin?: string;
  host?: string;
  xForwardedHost?: string;
  duration?: string | null;
}) {
  const fd = new FormData();
  fd.append("file", new File([WEBM_MAGIC], "clip.webm", { type: "audio/webm" }));
  if (opts.duration !== null && opts.duration !== undefined) {
    fd.append("durationSeconds", opts.duration);
  }
  const headers = new Headers();
  if (opts.origin) headers.set("origin", opts.origin);
  if (opts.host) headers.set("host", opts.host);
  if (opts.xForwardedHost) headers.set("x-forwarded-host", opts.xForwardedHost);
  return new Request("http://localhost:3000/api/transcribe", {
    method: "POST",
    headers,
    body: fd,
  });
}

describe("Module 19 Part A fixes (A5–A11)", () => {
  it("A5 & A6: /api/transcribe checks x-forwarded-host/Host and rejects missing or non-numeric durationSeconds with 400", async () => {
    mockRequireUser.mockResolvedValue({ user: { id: "u1" }, supabase: {} });
    mockIsSttConfigured.mockReturnValue(true);
    mockTranscribeAiAudio.mockResolvedValue({ text: "bonjour", durationInSeconds: 3, billedSeconds: 10 });

    const ok127 = await transcribePost(makeTranscribeRequest({
      origin: "http://127.0.0.1:4100",
      host: "127.0.0.1:4100",
      duration: "3",
    }));
    expect(ok127.status).toBe(200);

    const okForwarded = await transcribePost(makeTranscribeRequest({
      origin: "https://gts.example.com",
      host: "internal:3000",
      xForwardedHost: "gts.example.com, proxy.internal",
      duration: "3",
    }));
    expect(okForwarded.status).toBe(200);

    const badOrigin = await transcribePost(makeTranscribeRequest({
      origin: "https://evil.example.com",
      host: "127.0.0.1:4100",
      duration: "3",
    }));
    expect(badOrigin.status).toBe(403);

    for (const badDur of [null, "", "abc", "-1"]) {
      const res = await transcribePost(makeTranscribeRequest({
        origin: "http://127.0.0.1:4100",
        host: "127.0.0.1:4100",
        duration: badDur,
      }));
      expect(res.status).toBe(400);
    }

    const tooLong = await transcribePost(makeTranscribeRequest({
      origin: "http://127.0.0.1:4100",
      host: "127.0.0.1:4100",
      duration: "61",
    }));
    expect(tooLong.status).toBe(400);
  });

  it("A7 & A8: extractUniversityDraftFromText normalizes currency words/signs, never guesses EUR, flags unverified programs", async () => {
    const model = createFakeLanguageModel({
      responses: [{
        type: "text",
        text: JSON.stringify({
          name: { value: "Uni Example", quote: "Uni Example" },
          city: { value: "Bruxelles", quote: "Bruxelles" },
          countryName: { value: "Belgique", quote: "Belgique" },
          websiteUrl: { value: null, quote: null },
          applicationUrl: { value: null, quote: null },
          feeAmount: { value: 120, quote: "120 euros" },
          feeCurrency: { value: "euros", quote: "120 euros" },
          howToApply: { value: null, quote: null },
          languageRequirement: { value: null, quote: null },
          requiredDocuments: ["Relevé de notes"],
          levels: ["Licence"],
          studyFields: [],
          programs: [
            { name: "Licence Informatique", level: "Licence", quote: "Licence Informatique" },
            { name: "INVENTED MBA", level: "Master", quote: "We offer a secret MBA" },
          ],
        }),
      }],
    });
    const out = await extractUniversityDraftFromText({
      pastedText: "Uni Example in Bruxelles, Belgique. Fee: 120 euros. Program: Licence Informatique.",
      countries: [{ id: "c-fr", code: "fr", nameFr: "France", nameEn: "France", nameAr: "فرنسا" }],
      levels: [{ id: "l-lic", code: "licence", nameFr: "Licence", nameEn: "Bachelor" }],
      studyFields: [],
      modelOverride: model,
      env: { ANTHROPIC_API_KEY: "fake", AI_STRONG_MODEL: "claude-sonnet-5-5" },
    });
    expect(out.draft.countryId).toBeNull();
    expect(out.draft.feeCurrency.value).toBe("EUR");
    expect(out.draft.programs[0].quoteVerified).toBe(true);
    expect(out.draft.programs[1].quoteVerified).toBe(false);

    expect(normalizeFeeCurrency("€")).toBe("EUR");
    expect(normalizeFeeCurrency("euros")).toBe("EUR");
    expect(normalizeFeeCurrency("يورو")).toBe("EUR");
    expect(normalizeFeeCurrency("$")).toBe("USD");
    expect(normalizeFeeCurrency("dollars")).toBe("USD");
    expect(normalizeFeeCurrency("£")).toBe("GBP");
    expect(normalizeFeeCurrency("CHF")).toBe("CHF");
    expect(normalizeFeeCurrency("DT")).toBe("TND");
    expect(normalizeFeeCurrency("RON")).toBe("RON");
    expect(normalizeFeeCurrency("banana-coins")).toBeNull();
  });

  it("A7: persistDraftExtras saves docs under selected levels, matches program level_id, dedupes, and reports errors", async () => {
    const insertedPrograms: Array<{ university_id: string; name: string; level_id: string | null }> = [];
    let updatedDocs: Record<string, string[]> | null = null;
    const makeFakeSupabase = (failPrograms = false) => ({
      from: (table: string) => {
        if (table === "levels") {
          return {
            select: () => ({
              eq: () => ({
                neq: async () => ({
                  data: [
                    { id: "lvl-lic", code: "licence", name_fr: "Licence", name_en: "Bachelor", name_ar: "إجازة" },
                    { id: "lvl-mas", code: "master", name_fr: "Master", name_en: "Master", name_ar: "ماستر" },
                  ],
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === "universities") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: { required_documents: { licence: [], master: [], doctorate: [] } }, error: null }),
              }),
            }),
            update: (payload: { required_documents: Record<string, string[]> }) => {
              updatedDocs = payload.required_documents;
              return { eq: async () => ({ error: null }) };
            },
          };
        }
        return {
          select: () => ({
            eq: async () => ({
              data: [{ name: "Licence Informatique", level_id: "lvl-lic" }],
              error: null,
            }),
          }),
          insert: async (rows: Array<{ university_id: string; name: string; level_id: string | null }>) => {
            if (failPrograms) return { error: { message: "boom" } };
            insertedPrograms.push(...rows);
            return { error: null };
          },
        };
      },
    }) as unknown as StaffSession["supabase"];

    const parsed = universityFormSchema.parse({
      name: "Uni Test",
      countryId: "11111111-1111-4111-8111-111111111111",
      levelIds: ["lvl-lic"].map(() => "22222222-2222-4222-8222-222222222222"),
      requiredDocumentsList: ["Baccalauréat"],
      draftPrograms: [
        { name: "licence informatique", level: "Licence" },
        { name: "Master IA", level: "Master" },
        { name: "Master IA", level: "master" },
      ],
      locale: "fr",
    });
    // Use level id matching the fake table
    parsed.levelIds = ["lvl-lic"];
    const res = await persistDraftExtras(makeFakeSupabase(false), "uni-1", parsed);
    expect(updatedDocs).toEqual({ licence: ["Baccalauréat"], master: [], doctorate: [] });
    expect(insertedPrograms).toEqual([{ university_id: "uni-1", name: "Master IA", level_id: "lvl-mas" }]);
    expect(res.skippedDuplicateProgramsCount).toBe(2);
    expect(res.warnings).toEqual([]);

    const failRes = await persistDraftExtras(makeFakeSupabase(true), "uni-1", parsed);
    expect(failRes.warnings).toContain("programsSaveFailed");
  });

  it("A10: verifyTranslationPreservesFacts compares amount currencies, standalone months, decimal equivalence, and English 'may'", () => {
    expect(verifyTranslationPreservesFacts("Fee 100 EUR", "Frais 100 USD").ok).toBe(false);
    expect(verifyTranslationPreservesFacts("Fee 100 euros", "Frais 100 dollars").ok).toBe(false);
    expect(verifyTranslationPreservesFacts("Apply by December 2026", "Postulez avant novembre 2026").ok).toBe(false);
    expect(verifyTranslationPreservesFacts("Fee 1,500.50 EUR", "Frais 1 500,50 €").ok).toBe(true);
    expect(verifyTranslationPreservesFacts("Fee 100 euros", "الرسوم 100 يورو").ok).toBe(true);
    expect(verifyTranslationPreservesFacts("You may 2 weeks later", "Vous pouvez 2 semaines plus tard").ok).toBe(true);
  });

  it("A11: stripSensitiveFromMemory redacts IBANs followed by bank names or lowercase and password copula c'est", () => {
    expect(stripSensitiveFromMemory("TN59 1000 6035 1835 9847 8831 BIAT")).toBe("[iban] BIAT");
    expect(stripSensitiveFromMemory("FR14 2004 1010 0505 0001 3M02 606 BANQUE BNP")).toBe("[iban] BANQUE BNP");
    expect(stripSensitiveFromMemory("tn59 1000 6035 1835 9847 8831")).toBe("[iban]");
    expect(stripSensitiveFromMemory("le mot de passe c'est Abc12345")).toContain("[redacted]");
    expect(stripSensitiveFromMemory("le mot de passe c'est Abc12345")).not.toContain("Abc12345");
    // Campus France strings must remain intact
    expect(stripSensitiveFromMemory("TN26-00123 et 260012345")).toBe("TN26-00123 et 260012345");
  });
});
