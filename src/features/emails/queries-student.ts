import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isEligibleOrgDomain } from "@/features/universities";
import type { AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth";
import type { Database } from "@/lib/supabase/database.types";
import { emailExtractedSchema } from "./ai/schemas";
import { loadUniversityDomainSets } from "./domain-sets";
import {
  asNullableNum,
  asNullableStr,
  parseAttachmentsList,
  parseProposedChanges,
} from "./queries-to-check";
import type {
  EmailAiChangeItem,
  EmailExtractedFacts,
  EmailListItem,
  StudentEmailsBundle,
  StudentMailFilter,
} from "./types";

const PAGE_SIZE = 20;

const EMAIL_COLUMNS =
  "id, imap_uid, student_id, application_id, matched_by, sender, sender_name, subject, received_at, body_text, body_pruned_at, attachments, is_restricted, summary, category, deadline, urgency, importance, importance_reason, ai_match_status, confidence, model_used, review_status, ai_status, last_error, dismiss_reason, proposed_changes, ai_attachment_meta, extracted, email_reads(id)";

type Client = SupabaseClient<Database>;

function parseExtracted(raw: unknown): EmailExtractedFacts | null {
  const parsed = emailExtractedSchema.safeParse(raw);
  if (!parsed.success) return null;
  const { programName, amountMinor, currency, documentsList, referenceNumber } = parsed.data;
  return { programName, amountMinor, currency, documentsList, referenceNumber };
}

async function resolveUniversityNamesByApplication(supabase: Client, appIds: string[]): Promise<Map<string, { id: string; name: string }>> {
  const map = new Map<string, { id: string; name: string }>();
  if (appIds.length === 0) return map;
  const { data } = await supabase.from("applications").select("id, university_id, universities!applications_university_id_fkey(name)").in("id", appIds);
  for (const row of data ?? []) {
    const uni = row.universities as { name?: string } | null;
    if (uni?.name && row.university_id) map.set(row.id, { id: row.university_id, name: uni.name });
  }
  return map;
}

function groupEmailChanges(rows: Array<Database["public"]["Tables"]["email_ai_changes"]["Row"]>) {
  const map = new Map<string, EmailAiChangeItem[]>();
  for (const c of rows) {
    const arr = map.get(c.email_id) ?? [];
    arr.push({
      id: c.id,
      emailId: c.email_id,
      studentId: c.student_id,
      entity: c.entity as EmailAiChangeItem["entity"],
      entityId: c.entity_id,
      field: c.field,
      beforeValue: c.before_value,
      afterValue: c.after_value,
      confidence: Number(c.confidence),
      model: c.model,
      appliedBy: c.applied_by as "ai" | "staff",
      appliedAt: c.applied_at,
      undoneAt: c.undone_at,
      undoneByName: null,
    });
    map.set(c.email_id, arr);
  }
  return map;
}

function mapEmailAiMeta(r: Record<string, unknown>) {
  return {
    summary: asNullableStr(r.summary), category: asNullableStr(r.category), deadline: asNullableStr(r.deadline),
    urgency: asNullableStr(r.urgency), importance: asNullableNum(r.importance), importanceReason: asNullableStr(r.importance_reason),
    aiMatchStatus: asNullableStr(r.ai_match_status), confidence: asNullableNum(r.confidence), modelUsed: asNullableStr(r.model_used),
    reviewStatus: asNullableStr(r.review_status), aiStatus: asNullableStr(r.ai_status), lastError: asNullableStr(r.last_error),
    dismissReason: asNullableStr(r.dismiss_reason), proposedChanges: parseProposedChanges(r.proposed_changes),
    aiAttachmentMeta: (r.ai_attachment_meta as EmailListItem["aiAttachmentMeta"]) ?? null,
    extracted: parseExtracted(r.extracted),
  };
}

function mapStudentEmailItem(
  r: Record<string, unknown>,
  uniMap: Map<string, { id: string; name: string }>,
  changesByEmail: Map<string, EmailAiChangeItem[]>,
): EmailListItem {
  const id = String(r.id);
  const appId = asNullableStr(r.application_id);
  const uniInfo = appId ? uniMap.get(appId) : undefined;
  return {
    id, imapUid: typeof r.imap_uid === "number" ? r.imap_uid : null,
    studentId: asNullableStr(r.student_id), studentName: null, applicationId: appId,
    universityId: uniInfo?.id ?? null, universityName: uniInfo?.name ?? null,
    matchedBy: asNullableStr(r.matched_by), sender: String(r.sender ?? ""),
    senderName: asNullableStr(r.sender_name), subject: String(r.subject ?? ""),
    receivedAt: String(r.received_at ?? ""), bodyText: asNullableStr(r.body_text),
    bodyPrunedAt: asNullableStr(r.body_pruned_at), attachments: parseAttachmentsList(r.attachments),
    isRestricted: Boolean(r.is_restricted), isRead: Array.isArray(r.email_reads) && r.email_reads.length > 0,
    aiChanges: changesByEmail.get(id) ?? [], ...mapEmailAiMeta(r),
  };
}

/** Own read markers only: RLS hides the other users' rows, so an empty embed means unread for me. */
async function countUnread(supabase: Client, studentId: string): Promise<number> {
  const { count } = await supabase
    .from("emails")
    .select("id, email_reads(id)", { count: "exact", head: true })
    .eq("student_id", studentId)
    .eq("is_restricted", false)
    .is("email_reads", null);
  return count ?? 0;
}

async function countAll(supabase: Client, studentId: string): Promise<number> {
  const { count } = await supabase
    .from("emails")
    .select("id", { count: "exact", head: true })
    .eq("student_id", studentId)
    .eq("is_restricted", false);
  return count ?? 0;
}

function listQuery(supabase: Client, studentId: string, filter: StudentMailFilter) {
  const columns = filter === "todo" ? `${EMAIL_COLUMNS}, student_tasks!inner(id)` : EMAIL_COLUMNS;
  const query = supabase
    .from("emails")
    .select(columns, { count: "exact" })
    .eq("student_id", studentId)
    .eq("is_restricted", false);
  if (filter === "unread") return query.is("email_reads", null);
  if (filter === "todo") return query.is("student_tasks.done_at", null);
  return query;
}

async function loadFocusedRow(supabase: Client, studentId: string, emailId: string) {
  const { data } = await supabase
    .from("emails")
    .select(EMAIL_COLUMNS)
    .eq("id", emailId)
    .eq("student_id", studentId)
    .eq("is_restricted", false);
  return (data ?? []) as Array<Record<string, unknown>>;
}

async function toEmailItems(supabase: Client, studentId: string, rows: Array<Record<string, unknown>>): Promise<EmailListItem[]> {
  if (rows.length === 0) return [];
  const appIds = [...new Set(rows.map((r) => asNullableStr(r.application_id)).filter((v): v is string => Boolean(v)))];
  const [uniMap, changesRes, domainSets, studentRes] = await Promise.all([
    resolveUniversityNamesByApplication(supabase, appIds),
    supabase.from("email_ai_changes").select("id, email_id, student_id, entity, entity_id, field, before_value, after_value, confidence, model, applied_by, applied_by_user_id, applied_at, undone_by, undone_at, created_at").in("email_id", rows.map((r) => String(r.id))).order("applied_at", { ascending: false }),
    loadUniversityDomainSets(supabase),
    supabase.from("students").select("email, application_email").eq("id", studentId).maybeSingle(),
  ]);
  const changesByEmail = groupEmailChanges(changesRes.data ?? []);
  const studentEmails = [studentRes.data?.email, studentRes.data?.application_email];
  return rows.map((r) => {
    const item = mapStudentEmailItem(r, uniMap, changesByEmail);
    const suggestedDomain = isEligibleOrgDomain({
      senderEmail: item.sender,
      isRestricted: item.isRestricted,
      aiCategory: item.category,
      linkedUniversityId: item.universityId ?? null,
      studentEmails,
      knownDomains: domainSets.knownDomains,
      dismissedDomains: domainSets.dismissedDomains,
    });
    return { ...item, suggestedDomain };
  });
}

export interface StudentEmailsParams {
  page?: number;
  filter?: StudentMailFilter;
  /** Email opened by a link: loaded on its own when it is not on the requested page. */
  focusEmailId?: string | null;
}

export async function getStudentEmailsData(
  locale: AppLocale,
  studentId: string,
  { page = 1, filter = "all", focusEmailId = null }: StudentEmailsParams = {},
): Promise<StudentEmailsBundle> {
  const { supabase } = await requireUser({ locale });
  const loadedAt = new Date().toISOString();
  const from = (page - 1) * PAGE_SIZE;

  const [listRes, unreadCount, totalAll] = await Promise.all([
    listQuery(supabase, studentId, filter).order("received_at", { ascending: false }).range(from, from + PAGE_SIZE - 1),
    countUnread(supabase, studentId),
    countAll(supabase, studentId),
  ]);

  const rows = (listRes.data ?? []) as unknown as Array<Record<string, unknown>>;
  const isFocusMissing = focusEmailId !== null && !rows.some((r) => r.id === focusEmailId);
  const extraRows = isFocusMissing ? await loadFocusedRow(supabase, studentId, focusEmailId) : [];
  const items = await toEmailItems(supabase, studentId, [...rows, ...extraRows]);

  return {
    items: items.slice(0, rows.length),
    focused: items[rows.length] ?? null,
    total: listRes.count ?? 0,
    totalAll,
    unreadCount,
    page,
    pageSize: PAGE_SIZE,
    filter,
    failed: listRes.error !== null,
    loadedAt,
  };
}
