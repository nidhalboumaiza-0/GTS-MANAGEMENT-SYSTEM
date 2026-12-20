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

export interface CorrectionRedactionNames {
  studentNames?: Array<string | null | undefined>;
  contactNames?: Array<string | null | undefined>;
}

const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const PASSPORT_RE = /\b(?:[A-Z]{1,2}\d{5,9}|passport\s*[:#]?\s*[A-Z0-9-]+|passeport\s*[:#]?\s*[A-Z0-9-]+)\b/gi;
const PHONE_RE = /(?:\+?\d[\d\s().-]{7,}\d)/g;
const AMOUNT_RE = /\b\d+(?:[.,]\d{1,3})?\s*(?:EUR|TND|CHF|RON|USD|GBP|€|DT)\b/gi;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function expandNameCandidates(names: Array<string | null | undefined> | undefined): string[] {
  const out = new Set<string>();
  for (const raw of names ?? []) {
    const clean = raw?.trim();
    if (!clean || clean.length < 3) continue;
    out.add(clean);
    for (const part of clean.split(/\s+/)) {
      if (part.length >= 3) out.add(part);
    }
  }
  return [...out].sort((a, b) => b.length - a.length);
}

function replaceNames(text: string, names: Array<string | null | undefined> | undefined, placeholder: string): string {
  let result = text;
  for (const candidate of expandNameCandidates(names)) {
    const re = new RegExp(`(?<!\\p{L})${escapeRegExp(candidate)}(?!\\p{L})`, "giu");
    result = result.replace(re, placeholder);
  }
  return result;
}

export function sanitizeCorrectionText(
  raw: string | null | undefined,
  maxLen = 160,
  names?: CorrectionRedactionNames,
): string {
  if (!raw) return "";
  const scrubbed = raw
    .replace(EMAIL_RE, "[email]")
    .replace(PASSPORT_RE, "[passport]")
    .replace(PHONE_RE, "[phone]")
    .replace(AMOUNT_RE, "[amount]")
    .replace(/<\/?untrusted_email>/gi, "");
  const withStudents = replaceNames(scrubbed, names?.studentNames, "[student]");
  const withContacts = replaceNames(withStudents, names?.contactNames, "[contact]");
  return withContacts.replace(/\s+/g, " ").trim().slice(0, maxLen);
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

async function loadRedactionNames(
  admin: SupabaseClient<Database>,
  studentId: string,
  universityId: string | null,
): Promise<CorrectionRedactionNames> {
  try {
    const { data: stu } = await admin
      .from("students")
      .select("first_name, last_name, name_ar")
      .eq("id", studentId)
      .maybeSingle();
    const studentNames = stu
      ? [stu.first_name, stu.last_name, `${stu.first_name} ${stu.last_name}`.trim(), stu.name_ar].filter((v): v is string => Boolean(v))
      : [];
    const uniIds = universityId
      ? [universityId]
      : ((await admin.from("applications").select("university_id").eq("student_id", studentId)).data ?? [])
          .map((r) => r.university_id)
          .filter((v): v is string => Boolean(v));
    const contactNames = uniIds.length > 0
      ? ((await admin.from("university_contacts").select("person_name").in("university_id", uniIds)).data ?? [])
          .map((r) => r.person_name)
          .filter((v): v is string => Boolean(v))
      : [];
    return { studentNames, contactNames };
  } catch {
    return {};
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
    redactionNames?: CorrectionRedactionNames;
  },
): Promise<void> {
  const names = params.redactionNames ?? (await loadRedactionNames(admin, params.studentId, params.universityId));
  await admin.from("email_ai_corrections").insert({
    email_id: params.emailId,
    student_id: params.studentId,
    university_id: params.universityId,
    original_type: params.originalType,
    original_proposals: params.originalProposals as unknown as NonNullable<Json>,
    corrected_type: params.correctedType,
    corrected_proposals: params.correctedProposals as unknown as NonNullable<Json>,
    action: params.action,
    reason: sanitizeCorrectionText(params.reason, 200, names) || null,
    summary_snapshot: sanitizeCorrectionText(params.summarySnapshot, 240, names) || null,
    corrected_by: params.correctedBy,
  });
}
