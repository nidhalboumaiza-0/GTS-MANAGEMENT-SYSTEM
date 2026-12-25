import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

const DEFAULT_RETENTION_MONTHS = 12;
const DECISION_AI_CATEGORIES = new Set([
  "acceptance",
  "refusal",
  "interview_invitation",
  "visa_update",
  "refund",
]);

export interface EmailRetentionResult {
  dryRun: boolean;
  retentionMonths: number;
  cutoffIso: string;
  scannedCount: number;
  eligibleCount: number;
  skippedLinkedToDecisionCount: number;
  prunedCount: number;
}

export async function readRetentionMonthsSetting(admin: SupabaseClient<Database>): Promise<number> {
  const { data } = await admin.from("app_settings").select("value").eq("key", "email_retention_months").maybeSingle();
  const raw = data?.value;
  if (typeof raw === "number" && Number.isInteger(raw) && raw >= 1) return raw;
  if (typeof raw === "string") {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isInteger(parsed) && parsed >= 1) return parsed;
  }
  return DEFAULT_RETENTION_MONTHS;
}

async function fetchDecisionLinkedEmailIds(admin: SupabaseClient<Database>, emailIds: string[]): Promise<Set<string>> {
  const protectedIds = new Set<string>();
  if (emailIds.length === 0) return protectedIds;
  const [changesRes, tasksRes] = await Promise.all([
    admin.from("email_ai_changes").select("email_id").in("email_id", emailIds),
    admin.from("student_tasks").select("source_email_id").in("source_email_id", emailIds),
  ]);
  for (const r of changesRes.data ?? []) {
    if (r.email_id) protectedIds.add(r.email_id);
  }
  for (const r of tasksRes.data ?? []) {
    if (r.source_email_id) protectedIds.add(r.source_email_id);
  }
  return protectedIds;
}

function isProtectedDecisionRow(
  row: { id: string; review_status: string | null; category: string | null },
  linkedIds: Set<string>,
): boolean {
  if (linkedIds.has(row.id)) return true;
  if (row.review_status === "confirmed") return true;
  return row.category !== null && DECISION_AI_CATEGORIES.has(row.category);
}

/**
 * B4: Nightly retention job for old email bodies.
 * Supports dry-run mode and NEVER prunes an email linked to a student decision.
 */
export async function runEmailRetentionJob(opts: {
  admin: SupabaseClient<Database>;
  now?: Date;
  dryRun?: boolean;
}): Promise<EmailRetentionResult> {
  const now = opts.now ?? new Date();
  const dryRun = opts.dryRun ?? true;
  const retentionMonths = await readRetentionMonthsSetting(opts.admin);
  const cutoff = new Date(now.getTime());
  cutoff.setUTCMonth(cutoff.getUTCMonth() - retentionMonths);
  const cutoffIso = cutoff.toISOString();

  const { data: candidates, error } = await opts.admin
    .from("emails")
    .select("id, review_status, category")
    .not("body_text", "is", null)
    .lt("received_at", cutoffIso)
    .limit(500);
  if (error) throw new Error(`Failed scanning expired emails: ${error.message}`);

  const rows = candidates ?? [];
  const linkedIds = await fetchDecisionLinkedEmailIds(opts.admin, rows.map((r) => r.id));
  const eligibleIds: string[] = [];
  let skippedLinkedToDecisionCount = 0;

  for (const row of rows) {
    if (isProtectedDecisionRow(row, linkedIds)) {
      skippedLinkedToDecisionCount += 1;
    } else {
      eligibleIds.push(row.id);
    }
  }

  let prunedCount = 0;
  if (!dryRun && eligibleIds.length > 0) {
    const { data: pruned, error: updErr } = await opts.admin
      .from("emails")
      .update({ body_text: null, body_pruned_at: now.toISOString() })
      .in("id", eligibleIds)
      .select("id");
    if (updErr) throw new Error(`Failed pruning expired email text: ${updErr.message}`);
    prunedCount = pruned?.length ?? 0;
  }

  return {
    dryRun,
    retentionMonths,
    cutoffIso,
    scannedCount: rows.length,
    eligibleCount: eligibleIds.length,
    skippedLinkedToDecisionCount,
    prunedCount,
  };
}
