import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { LanguageModel } from "ai";
import { AiBudgetPausedError, AiNotConfiguredError } from "@/lib/ai";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database, Json } from "@/lib/supabase/database.types";
import { applyEmailProposedChanges } from "./apply-changes";
// eslint-disable-next-line gts/cross-feature-imports -- server-only notes builder cannot be re-exported from client barrel
import { rebuildNotesForStudents } from "@/features/assistant/notes-builder";
import {
  needsManualAttachmentReview,
  parseAttachmentsList,
  readAllowedEmailAttachments,
  type AiAttachmentAuditMeta,
} from "./attachment-reader";
import { processCatalogFromEmailClassification } from "./catalog-updates";
import { classifyMatchedEmail } from "./classifier";
import { loadRelevantCorrectionExamples } from "./corrections";
import { ImapFlowInboxClient } from "../imap-client";
import {
  emitBudgetNotificationsIfNeeded,
  emitManualAttachmentNotification,
  emitOutcomeNotifications,
  loadStudentEmailContext,
  markBudgetPausedEmail,
  markFailedFinalEmail,
  type PendingEmailRow,
} from "./classify-helpers";
import { normalizeSafeProposedChanges, shouldAutoApplyClassification } from "./normalize-proposals";
import { AI_MAX_ATTEMPTS, type EmailClassificationOutput, type ProposedEmailChange } from "./schemas";
import { classifyEmailSender, extractSenderDomain, type EmailSenderClass } from "./sender-class";

export interface ClassifyPendingResult {
  processed: number;
  autoApplied: number;
  toCheck: number;
  failed: number;
  pausedByBudget: boolean;
  notConfigured: boolean;
}

interface ClassifyLoopOpts {
  admin: SupabaseClient<Database>;
  fastModelOverride?: LanguageModel;
  strongModelOverride?: LanguageModel;
  env?: Record<string, string | undefined>;
}

function buildClassificationUpdate(params: {
  row: PendingEmailRow;
  classification: EmailClassificationOutput;
  modelUsed: string;
  proposals: ProposedEmailChange[];
  autoApply: boolean;
  attachmentMeta?: AiAttachmentAuditMeta;
}) {
  const { row, classification, proposals, autoApply } = params;
  return {
    summary: classification.summary, category: classification.type,
    deadline: classification.extracted.deadline ?? null, action_required: proposals[0]?.title ?? proposals[0]?.note ?? null,
    urgency: classification.urgency, importance: classification.importance ?? 3, importance_reason: classification.importanceReason ?? null,
    language: classification.language, extracted: classification.extracted as unknown as NonNullable<Json>,
    proposed_changes: proposals as unknown as NonNullable<Json>, confidence: classification.confidence,
    model_used: params.modelUsed, review_status: autoApply ? "auto_applied" : "to_check",
    ai_status: "done", ai_error: null, last_error: null, ai_attempts: row.ai_attempts + 1,
    ai_processed_at: new Date().toISOString(),
    ...(params.attachmentMeta ? { ai_attachment_meta: params.attachmentMeta as unknown as NonNullable<Json> } : {}),
  };
}

async function persistClassificationResult(params: {
  admin: SupabaseClient<Database>;
  row: PendingEmailRow;
  studentFullName: string;
  classification: EmailClassificationOutput;
  modelUsed: string;
  proposals: ProposedEmailChange[];
  autoApply: boolean;
  attachmentMeta?: AiAttachmentAuditMeta;
}): Promise<{ createdDocumentTask: boolean }> {
  const { admin, row, classification, proposals, autoApply } = params;
  const applied =
    autoApply && proposals.length > 0
      ? await applyEmailProposedChanges({
          admin, emailId: row.id, studentId: row.student_id, studentName: params.studentFullName,
          confidence: classification.confidence, model: params.modelUsed, actorMode: "ai", actorUserId: null, changes: proposals,
        })
      : { createdDocumentTask: false };

  const { error } = await admin.from("emails").update(buildClassificationUpdate(params)).eq("id", row.id);
  if (error) throw new Error(`Failed saving classification: ${error.message}`);
  return { createdDocumentTask: applied.createdDocumentTask };
}

async function handleClassifyFailure(params: {
  err: unknown;
  row: PendingEmailRow;
  studentName: string;
  admin: SupabaseClient<Database>;
  summary: ClassifyPendingResult;
}): Promise<"continue" | "stop"> {
  if (params.err instanceof AiBudgetPausedError) {
    params.summary.pausedByBudget = true;
    await markBudgetPausedEmail(params.admin, params.row, params.studentName);
    await emitBudgetNotificationsIfNeeded(params.admin, true);
    return "stop";
  }
  if (params.err instanceof AiNotConfiguredError) {
    params.summary.notConfigured = true;
    return "stop";
  }
  const msg = params.err instanceof Error ? params.err.message.slice(0, 400) : "Classification failed";
  params.summary.failed += 1;
  const nextAttempts = params.row.ai_attempts + 1;
  if (nextAttempts >= AI_MAX_ATTEMPTS) {
    await markFailedFinalEmail(params.admin, params.row, params.studentName, msg);
  } else {
    await params.admin
      .from("emails")
      .update({ ai_status: "failed", ai_error: msg, last_error: msg, ai_attempts: nextAttempts })
      .eq("id", params.row.id);
  }
  return "continue";
}

async function fetchStreamToBytes(stream: AsyncIterable<Uint8Array>): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let total = 0;
  for await (const chunk of stream) {
    chunks.push(chunk);
    total += chunk.byteLength;
    if (total > 5 * 1024 * 1024 + 1) break;
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

async function loadAttachmentsForEmail(row: PendingEmailRow, senderClass: EmailSenderClass) {
  const inbox = new ImapFlowInboxClient();
  return readAllowedEmailAttachments({
    attachments: parseAttachmentsList(row.attachments),
    bodyText: row.body_text,
    isRestricted: row.is_restricted,
    imapUid: row.imap_uid ?? null,
    senderClass,
    fetcher: async (uid, part) => {
      if (!inbox.isConfigured()) return null;
      const dl = await inbox.withReadOnlyMailbox((m) => m.downloadPart(uid, part));
      return dl ? fetchStreamToBytes(dl.content) : null;
    },
  });
}

async function processSinglePendingEmail(
  row: PendingEmailRow,
  opts: ClassifyLoopOpts,
  summary: ClassifyPendingResult,
): Promise<"continue" | "stop"> {
  const ctx = await loadStudentEmailContext(opts.admin, row.student_id);
  const studentName = ctx.fullName || ctx.firstName;
  const senderClass = classifyEmailSender({
    sender: row.sender,
    studentEmails: ctx.studentEmails,
    inboxDomain: extractSenderDomain(opts.env?.INBOX_EMAIL ?? process.env.INBOX_EMAIL),
    knownUniversityDomains: ctx.universityDomains,
  });
  try {
    const corrections = await loadRelevantCorrectionExamples(opts.admin, {
      universityIds: ctx.applications.map((a) => a.universityId),
    });
    const attResult = await loadAttachmentsForEmail(row, senderClass);
    const res = await classifyMatchedEmail({
      context: { emailId: row.id, subject: row.subject, bodyText: row.body_text, sender: row.sender, senderName: row.sender_name, receivedAt: row.received_at, isRestricted: row.is_restricted, studentFirstName: ctx.firstName, hasVisaFile: ctx.hasVisaFile, applications: ctx.applications, documentTypeCodes: ctx.documentTypeCodes, correctionExamples: corrections, attachmentFileParts: attResult.fileParts },
      supabase: opts.admin, fastModelOverride: opts.fastModelOverride, strongModelOverride: opts.strongModelOverride, env: opts.env,
    });
    if (res.fallbackTextOnly) attResult.meta.fallbackTextOnly = true;
    const proposals = normalizeSafeProposedChanges({ classification: res.classification, applications: ctx.applications, defaultApplicationId: row.application_id, hasVisaFile: ctx.hasVisaFile });
    const baseAutoApply = shouldAutoApplyClassification(res.classification, proposals);
    const manualReview = needsManualAttachmentReview({ meta: attResult.meta, senderClass, emailCategory: res.classification.type });
    const autoApply = baseAutoApply;
    const saved = await persistClassificationResult({ admin: opts.admin, row, studentFullName: studentName, classification: res.classification, modelUsed: res.modelUsed, proposals, autoApply, attachmentMeta: attResult.meta });
    await processCatalogFromEmailClassification({
      admin: opts.admin, emailId: row.id, studentId: row.student_id, sender: row.sender, defaultApplicationId: row.application_id, applications: ctx.applications, classification: res.classification, modelUsed: res.modelUsed, blockedSenderEmails: ctx.studentEmails, env: opts.env,
    });
    await emitOutcomeNotifications({ admin: opts.admin, emailId: row.id, studentId: row.student_id, studentName, subject: row.subject, classification: res.classification, autoApplied: autoApply, createdDocumentTask: saved.createdDocumentTask });
    if (manualReview) {
      await emitManualAttachmentNotification({ admin: opts.admin, emailId: row.id, studentId: row.student_id, studentName, skippedCount: attResult.meta.skipped.length });
    }
    summary.processed += 1;
    if (autoApply) summary.autoApplied += 1;
    else summary.toCheck += 1;
    return "continue";
  } catch (err) {
    return handleClassifyFailure({ err, row, studentName, admin: opts.admin, summary });
  }
}

function shouldSkipPendingRow(row: PendingEmailRow & { review_status?: string | null }): boolean {
  return row.review_status === "confirmed" || row.review_status === "ignored" || row.ai_attempts >= AI_MAX_ATTEMPTS;
}

async function fetchPendingEmailRows(admin: SupabaseClient<Database>, limit: number, emailIds?: string[]) {
  let query = admin
    .from("emails")
    .select("id, student_id, application_id, sender, sender_name, subject, body_text, received_at, is_restricted, ai_attempts, review_status, attachments, imap_uid")
    .eq("is_restricted", false)
    .not("student_id", "is", null)
    .in("ai_status", ["pending", "failed"])
    .lt("ai_attempts", AI_MAX_ATTEMPTS)
    .or("review_status.is.null,review_status.not.in.(confirmed,ignored)");
  if (emailIds && emailIds.length > 0) query = query.in("id", emailIds);
  const { data, error } = await query.order("received_at", { ascending: true }).limit(limit);
  return error || !data ? [] : (data as Array<PendingEmailRow & { review_status?: string | null }>);
}

export async function classifyPendingMatchedEmails(opts: {
  admin?: SupabaseClient<Database>;
  limit?: number;
  emailIds?: string[];
  fastModelOverride?: LanguageModel;
  strongModelOverride?: LanguageModel;
  env?: Record<string, string | undefined>;
} = {}): Promise<ClassifyPendingResult> {
  const admin = opts.admin ?? createAdminClient();
  const limit = Math.min(50, Math.max(1, opts.limit ?? 20));
  const summary: ClassifyPendingResult = { processed: 0, autoApplied: 0, toCheck: 0, failed: 0, pausedByBudget: false, notConfigured: false };
  const pendingRows = await fetchPendingEmailRows(admin, limit, opts.emailIds);
  const touchedStudentIds: string[] = [];
  for (const row of pendingRows) {
    if (shouldSkipPendingRow(row)) continue;
    const before = summary.processed;
    const decision = await processSinglePendingEmail(row, { admin, fastModelOverride: opts.fastModelOverride, strongModelOverride: opts.strongModelOverride, env: opts.env }, summary);
    if (summary.processed > before) touchedStudentIds.push(row.student_id);
    if (decision === "stop") break;
  }
  if (touchedStudentIds.length > 0 && !summary.pausedByBudget && !summary.notConfigured) {
    await rebuildNotesForStudents({ admin, studentIds: touchedStudentIds, fastModelOverride: opts.fastModelOverride, env: opts.env });
  }
  if (!summary.pausedByBudget) await emitBudgetNotificationsIfNeeded(admin, false);
  return summary;
}
