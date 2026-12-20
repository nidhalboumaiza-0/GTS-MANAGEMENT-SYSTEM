import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/supabase/database.types";
import type { ProposedEmailChange } from "./schemas";

export const MAX_CORRECTION_EXAMPLES = 5;

export interface CorrectionExample {
  originalType: string | null;
  correctedType: string | null;
  action: "accepted_edited" | "dismissed";
  summary: string | null;
  reason: string | null;
  universityId: string | null;
}

const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const PASSPORT_RE = /\b(?:[A-Z]{1,2}\d{5,9}|passport\s*[:#]?\s*[A-Z0-9-]+|passeport\s*[:#]?\s*[A-Z0-9-]+)\b/gi;
const PHONE_RE = /(?:\+?\d[\d\s().-]{7,}\d)/g;
const AMOUNT_RE = /\b\d+(?:[.,]\d{1,3})?\s*(?:EUR|TND|CHF|RON|USD|GBP|€|DT)\b/gi;

export function sanitizeCorrectionText(raw: string | null | undefined, maxLen = 160): string {
  if (!raw) return "";
  return raw
    .replace(EMAIL_RE, "[email]")
    .replace(PASSPORT_RE, "[passport]")
    .replace(PHONE_RE, "[phone]")
    .replace(AMOUNT_RE, "[amount]")
    .replace(/<\/?untrusted_email>/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function formatCorrectionExamplesBlock(examples: CorrectionExample[]): string {
  const safe = examples.slice(0, MAX_CORRECTION_EXAMPLES);
  if (safe.length === 0) return "";
  const lines = safe.map((ex, idx) => {
    const sum = sanitizeCorrectionText(ex.summary) || "(no summary)";
    const reason = sanitizeCorrectionText(ex.reason, 80);
    const aiPart = ex.originalType ?? "unknown";
    const humanPart = ex.action === "dismissed"
      ? `dismissed${reason ? ` (${reason})` : ""}`
      : `accepted_edited -> ${ex.correctedType ?? aiPart}`;
    return `${idx + 1}. summary="${sum}" | AI=${aiPart} | Human=${humanPart}`;
  });
  return `Past human corrections (learn category tendencies only; never copy details):\n${lines.join("\n")}`;
}

export function didHumanEditProposals(
  original: ProposedEmailChange[],
  submitted: ProposedEmailChange[],
): boolean {
  const norm = (list: ProposedEmailChange[]) =>
    JSON.stringify(
      list.map((c) => ({
        kind: c.kind,
        applicationId: c.applicationId ?? null,
        targetStatus: c.targetStatus ?? null,
        dueDate: c.dueDate ?? null,
        documentCodes: [...(c.documentCodes ?? [])].sort(),
        title: (c.title ?? "").trim(),
      })),
    );
  return norm(original) !== norm(submitted);
}

export async function loadRelevantCorrectionExamples(
  admin: SupabaseClient<Database>,
  opts: { universityIds?: string[]; typeHint?: string | null },
): Promise<CorrectionExample[]> {
  try {
    const { data } = await admin
      .from("email_ai_corrections")
      .select("original_type, corrected_type, action, summary_snapshot, reason, university_id, created_at")
      .order("created_at", { ascending: false })
      .limit(30);
    const rows = data ?? [];
    const uniSet = new Set(opts.universityIds ?? []);
    const ranked = [...rows].sort((a, b) => {
      const score = (r: typeof a) =>
        (opts.typeHint && r.original_type === opts.typeHint ? 2 : 0) +
        (r.university_id && uniSet.has(r.university_id) ? 1 : 0);
      return score(b) - score(a);
    });
    return ranked.slice(0, MAX_CORRECTION_EXAMPLES).map((r) => ({
      originalType: r.original_type,
      correctedType: r.corrected_type,
      action: r.action === "dismissed" ? "dismissed" : "accepted_edited",
      summary: sanitizeCorrectionText(r.summary_snapshot),
      reason: sanitizeCorrectionText(r.reason, 80),
      universityId: r.university_id,
    }));
  } catch {
    return [];
  }
}

export async function recordEmailAiCorrection(
  admin: SupabaseClient<Database>,
  params: {
    emailId: string;
    studentId: string;
    universityId: string | null;
    originalType: string | null;
    originalProposals: ProposedEmailChange[];
    correctedType: string | null;
    correctedProposals: ProposedEmailChange[];
    action: "accepted_edited" | "dismissed";
    reason: string | null;
    summarySnapshot: string | null;
    correctedBy: string;
  },
): Promise<void> {
  await admin.from("email_ai_corrections").insert({
    email_id: params.emailId,
    student_id: params.studentId,
    university_id: params.universityId,
    original_type: params.originalType,
    original_proposals: params.originalProposals as unknown as NonNullable<Json>,
    corrected_type: params.correctedType,
    corrected_proposals: params.correctedProposals as unknown as NonNullable<Json>,
    action: params.action,
    reason: sanitizeCorrectionText(params.reason, 200) || null,
    summary_snapshot: sanitizeCorrectionText(params.summarySnapshot, 240) || null,
    corrected_by: params.correctedBy,
  });
}
