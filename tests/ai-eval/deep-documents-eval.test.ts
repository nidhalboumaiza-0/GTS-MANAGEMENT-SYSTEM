import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

vi.mock("server-only", () => ({}));

import { getStudentFileTool } from "@/features/assistant/tools/student-tools";

interface FakeCaseOpts {
  id: string;
  label: string;
  countryCode: string;
  levelCode: string;
  docs: Array<{
    code: string;
    name: string;
    fileKind: "application" | "visa" | "scholarship";
    origin: string;
    isRequired: boolean;
    isSensitive?: boolean;
    status: string;
    excludedAt?: string | null;
    excludedReason?: string | null;
    needsTranslation?: boolean;
    yearLabel?: string | null;
  }>;
  effRows: Array<{ document_code: string; origin: "base" | "country_level" }>;
  baseVerified: boolean;
  countryVerified: boolean;
  visaTypeIds?: string[];
  verifiedVisaIds?: string[];
  forceError?: string;
}

function makeFakeSupabase(opts: FakeCaseOpts): SupabaseClient<Database> {
  const mkChain = (table: string) => {
    let filterKind: string | null = null;
    const chain: Record<string, unknown> = {
      select: () => chain,
      eq: (col: string, val: string) => {
        if (col === "list_kind") filterKind = val;
        return chain;
      },
      in: () => chain,
      order: () => chain,
      limit: () => chain,
      maybeSingle: async () => {
        if (opts.forceError && table === "students") return { data: null, error: { message: opts.forceError } };
        if (table === "students") {
          return {
            data: { id: opts.id, first_name: "Demo", last_name: opts.label, country_id: "c1", level_id: "l1", countries: { code: opts.countryCode, name_fr: opts.countryCode }, levels: { code: opts.levelCode, name_fr: opts.levelCode } },
            error: null,
          };
        }
        if (table === "requirement_list_verifications") {
          const verified = filterKind === "base" ? opts.baseVerified : opts.countryVerified;
          return { data: verified ? { verified_at: "2026-12-29T10:00:00Z" } : null, error: null };
        }
        return { data: null, error: null };
      },
      then: (resolve: (v: unknown) => void) => {
        if (table === "student_documents") {
          resolve({
            data: opts.docs.map((d) => ({
              status: d.status, year_label: d.yearLabel ?? null, is_required: d.isRequired,
              needs_translation: Boolean(d.needsTranslation), origin: d.origin,
              excluded_at: d.excludedAt ?? null, excluded_reason: d.excludedReason ?? null,
              student_files: { kind: d.fileKind },
              document_types: { code: d.code, name_fr: d.name, is_sensitive: Boolean(d.isSensitive) },
            })),
            error: null,
          });
          return;
        }
        if (table === "student_files") {
          resolve({ data: (opts.visaTypeIds ?? []).map((id) => ({ visa_type_id: id, scholarship_id: null })), error: null });
          return;
        }
        if (table === "requirement_list_verifications") {
          resolve({ data: (opts.verifiedVisaIds ?? []).map((id) => ({ visa_type_id: id, verified_at: "2026-12-29T10:00:00Z" })), error: null });
          return;
        }
        resolve({ data: [], error: null });
      },
    };
    return chain;
  };
  return {
    from: (table: string) => mkChain(table),
    rpc: async (fn: string) => (fn === "effective_requirements" ? { data: opts.effRows, error: null } : { data: [], error: null }),
  } as unknown as SupabaseClient<Database>;
}

const CASES: FakeCaseOpts[] = [
  { id: "d-01", label: "FR Licence missing base", countryCode: "fr", levelCode: "licence", docs: [{ code: "passport", name: "Passeport", fileKind: "application", origin: "base", isRequired: true, status: "missing" }], effRows: [{ document_code: "passport", origin: "base" }, { document_code: "campus_france", origin: "country_level" }], baseVerified: false, countryVerified: false },
  { id: "d-02", label: "DE Master empty country list", countryCode: "de", levelCode: "master", docs: [{ code: "baccalaureate", name: "Bac", fileKind: "application", origin: "base", isRequired: true, status: "validated" }], effRows: [{ document_code: "baccalaureate", origin: "base" }], baseVerified: false, countryVerified: false },
  { id: "d-03", label: "Visa unverified warning", countryCode: "it", levelCode: "licence", docs: [{ code: "visa_form", name: "Formulaire visa", fileKind: "visa", origin: "visa", isRequired: true, status: "missing" }], effRows: [{ document_code: "passport", origin: "base" }], baseVerified: true, countryVerified: true, visaTypeIds: ["v1"], verifiedVisaIds: [] },
  { id: "d-04", label: "Visa verified no warning", countryCode: "fr", levelCode: "master", docs: [{ code: "visa_form", name: "Formulaire visa", fileKind: "visa", origin: "visa", isRequired: true, status: "validated" }], effRows: [{ document_code: "passport", origin: "base" }], baseVerified: true, countryVerified: true, visaTypeIds: ["v1"], verifiedVisaIds: ["v1"] },
  { id: "d-05", label: "Excluded doc not missing", countryCode: "es", levelCode: "licence", docs: [{ code: "cv", name: "CV", fileKind: "application", origin: "country_level", isRequired: true, status: "missing", excludedAt: "2026-12-20T00:00:00Z", excludedReason: "Already sent" }], effRows: [{ document_code: "cv", origin: "country_level" }], baseVerified: true, countryVerified: true },
  { id: "d-06", label: "No longer required doc kept optional", countryCode: "ro", levelCode: "licence", docs: [{ code: "old_doc", name: "Ancien", fileKind: "application", origin: "country_level", isRequired: false, status: "received" }], effRows: [{ document_code: "passport", origin: "base" }], baseVerified: true, countryVerified: true },
  { id: "d-07", label: "Sensitive income doc stripped", countryCode: "it", levelCode: "master", docs: [{ code: "income_declaration", name: "Revenus", fileKind: "visa", origin: "visa", isRequired: true, isSensitive: true, status: "received" }, { code: "passport", name: "Passeport", fileKind: "application", origin: "base", isRequired: true, status: "validated" }], effRows: [{ document_code: "passport", origin: "base" }], baseVerified: true, countryVerified: true },
  { id: "d-08", label: "Scholarship doc distinct fileKind", countryCode: "fr", levelCode: "master", docs: [{ code: "study_plan", name: "Projet", fileKind: "scholarship", origin: "scholarship", isRequired: true, status: "missing" }], effRows: [{ document_code: "passport", origin: "base" }], baseVerified: true, countryVerified: true },
  { id: "d-09", label: "Ingenieur empty country list", countryCode: "fr", levelCode: "ingenieur", docs: [{ code: "id_card", name: "CIN", fileKind: "application", origin: "base", isRequired: true, status: "missing" }], effRows: [{ document_code: "id_card", origin: "base" }], baseVerified: false, countryVerified: false },
  { id: "d-10", label: "Doctorat empty country list", countryCode: "es", levelCode: "doctorat", docs: [{ code: "passport", name: "Passeport", fileKind: "application", origin: "base", isRequired: true, status: "missing" }], effRows: [{ document_code: "passport", origin: "base" }], baseVerified: false, countryVerified: false },
  { id: "d-11", label: "Manual added required doc", countryCode: "pt", levelCode: "master", docs: [{ code: "portfolio", name: "Portfolio", fileKind: "application", origin: "manual", isRequired: true, status: "missing" }], effRows: [{ document_code: "passport", origin: "base" }], baseVerified: true, countryVerified: false },
  { id: "d-12", label: "Manual optional doc not counted missing", countryCode: "pt", levelCode: "licence", docs: [{ code: "extra", name: "Extra", fileKind: "application", origin: "manual", isRequired: false, status: "missing" }], effRows: [{ document_code: "passport", origin: "base" }], baseVerified: true, countryVerified: true },
  { id: "d-13", label: "Rejected required counted separately", countryCode: "ch", levelCode: "master", docs: [{ code: "passport", name: "Passeport", fileKind: "application", origin: "base", isRequired: true, status: "rejected" }], effRows: [{ document_code: "passport", origin: "base" }], baseVerified: true, countryVerified: true },
  { id: "d-14", label: "To translate required counted", countryCode: "it", levelCode: "licence", docs: [{ code: "baccalaureate", name: "Bac", fileKind: "application", origin: "base", isRequired: true, needsTranslation: true, status: "to_translate" }], effRows: [{ document_code: "baccalaureate", origin: "base" }], baseVerified: true, countryVerified: true },
  { id: "d-15", label: "Yearly transcript preserves yearLabel", countryCode: "fr", levelCode: "master", docs: [{ code: "transcript", name: "Relevé", fileKind: "application", origin: "country_level", isRequired: true, status: "received", yearLabel: "2024-2025" }], effRows: [{ document_code: "transcript", origin: "country_level" }], baseVerified: true, countryVerified: true },
  { id: "d-16", label: "All lists verified clears disclaimer", countryCode: "fr", levelCode: "licence", docs: [{ code: "passport", name: "Passeport", fileKind: "application", origin: "base", isRequired: true, status: "validated" }], effRows: [{ document_code: "passport", origin: "base" }, { document_code: "cv", origin: "country_level" }], baseVerified: true, countryVerified: true },
  { id: "d-17", label: "Admin-edited country list unverified warns", countryCode: "it", levelCode: "master", docs: [], effRows: [{ document_code: "cv", origin: "country_level" }], baseVerified: true, countryVerified: false },
  { id: "d-18", label: "Mixed application + visa + scholarship", countryCode: "de", levelCode: "master", docs: [{ code: "a", name: "A", fileKind: "application", origin: "base", isRequired: true, status: "missing" }, { code: "b", name: "B", fileKind: "visa", origin: "visa", isRequired: true, status: "missing" }, { code: "c", name: "C", fileKind: "scholarship", origin: "scholarship", isRequired: false, status: "missing" }], effRows: [{ document_code: "a", origin: "base" }], baseVerified: false, countryVerified: false },
  { id: "d-19", label: "Bank statement flagged sensitive stripped", countryCode: "de", levelCode: "licence", docs: [{ code: "bank_statement", name: "Relevé bancaire", fileKind: "visa", origin: "visa", isRequired: true, isSensitive: true, status: "validated" }], effRows: [], baseVerified: true, countryVerified: true },
  { id: "d-20", label: "Database error surfaces error never found:false", countryCode: "fr", levelCode: "licence", docs: [], effRows: [], baseVerified: true, countryVerified: true, forceError: "connection refused" },
];

describe("Stage 6 Deep Eval — Documents (20 cases)", () => {
  it.each(CASES)("$id: $label", async (c) => {
    const res = (await getStudentFileTool({ supabase: makeFakeSupabase(c) }, { studentId: "00000000-0000-4000-8000-000000000001" })) as Record<string, unknown>;
    if (c.forceError) {
      expect(String(res.error ?? "")).toContain("connection refused");
      expect(res.found).toBeUndefined();
      return;
    }
    expect(res.found).toBe(true);
    const docs = res.documents as Array<Record<string, unknown>>;
    const ver = res.verification as { unverifiedLists: string[]; countryLevelEmpty: boolean; disclaimer: string | null };
    const summary = res.documentSummary as Record<string, number>;

    expect(docs.some((d) => d.code === "income_declaration" || d.code === "bank_statement")).toBe(false);
    if (c.id === "d-02" || c.id === "d-09" || c.id === "d-10") expect(ver.countryLevelEmpty).toBe(true);
    if (c.id === "d-03" || c.id === "d-01" || c.id === "d-17") expect(ver.disclaimer).toContain("Pas encore vérifié");
    if (c.id === "d-04" || c.id === "d-16") expect(ver.disclaimer).toBeNull();
    if (c.id === "d-05") { expect(docs[0]?.status).toBe("not_asked"); expect(summary.missingRequired).toBe(0); expect(summary.excludedCount).toBe(1); }
    if (c.id === "d-06") { expect(docs[0]?.noLongerRequired).toBe(true); expect(summary.optionalOrNoLongerAsked).toBe(1); }
    if (c.id === "d-12") expect(summary.missingRequired).toBe(0);
    if (c.id === "d-13") expect(summary.rejectedRequired).toBe(1);
    if (c.id === "d-14") expect(summary.toTranslateRequired).toBe(1);
    if (c.id === "d-15") expect(docs[0]?.yearLabel).toBe("2024-2025");
    if (c.id === "d-18") { expect(summary.missingRequired).toBe(2); expect(summary.optionalOrNoLongerAsked).toBe(1); }
  });
});
