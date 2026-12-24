import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/supabase/database.types";
import { applyEmailProposedChanges } from "./apply-changes";
import type { AiAttachmentAuditMeta } from "./attachment-reader";
import type { PendingEmailRow } from "./classify-helpers";
import type { EmailClassificationOutput, ProposedEmailChange } from "./schemas";

export function extractRefusalFields(classification: EmailClassificationOutput) {
  if (classification.type !== "refusal") {
    return { refusal_reason_category: null, refusal_reason: null };
  }
  return {
    refusal_reason_category: classification.refusalReasonCategory ?? null,
    refusal_reason: classification.refusalReason?.trim() || null,
  };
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
    summary: classification.summary,
    category: classification.type,
    deadline: classification.extracted.deadline ?? null,
    action_required: proposals[0]?.title ?? proposals[0]?.note ?? null,
    urgency: classification.urgency,
    importance: classification.importance ?? 3,
    importance_reason: classification.importanceReason ?? null,
    ...extractRefusalFields(classification),
    language: classification.language,
    extracted: classification.extracted as unknown as NonNullable<Json>,
    proposed_changes: proposals as unknown as NonNullable<Json>,
    confidence: classification.confidence,
    model_used: params.modelUsed,
    review_status: autoApply ? "auto_applied" : "to_check",
    ai_status: "done",
    ai_error: null,
    last_error: null,
    ai_attempts: row.ai_attempts + 1,
    ai_processed_at: new Date().toISOString(),
    ...(params.attachmentMeta ? { ai_attachment_meta: params.attachmentMeta as unknown as NonNullable<Json> } : {}),
  };
}

export async function syncRefusalReasonToApplications(params: {
  admin: SupabaseClient<Database>;
  proposals: ProposedEmailChange[];
  refusalCategory: string | null;
  refusalReason: string | null;
}) {
  const cat = params.refusalCategory?.trim() || null;
  const reason = params.refusalReason?.trim() || null;
  if (!cat && !reason) return;
  for (const p of params.proposals) {
    if (p.kind !== "application_status" || p.targetStatus !== "refused" || !p.applicationId) continue;
    const { error } = await params.admin
      .from("applications")
      .update({ refusal_reason_category: cat, refusal_reason: reason })
      .eq("id", p.applicationId);
    if (error) throw new Error(`Failed saving refusal reason on application: ${error.message}`);
  }
}

export async function persistClassificationResult(params: {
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

  if (autoApply && classification.type === "refusal") {
    const refusal = extractRefusalFields(classification);
    await syncRefusalReasonToApplications({
      admin,
      proposals,
      refusalCategory: refusal.refusal_reason_category,
      refusalReason: refusal.refusal_reason,
    });
  }

  const updatePayload = buildClassificationUpdate(params) as Database["public"]["Tables"]["emails"]["Update"];
  const { error } = await admin.from("emails").update(updatePayload).eq("id", row.id);
  if (error) throw new Error(`Failed saving classification: ${error.message}`);
  return { createdDocumentTask: applied.createdDocumentTask };
}
