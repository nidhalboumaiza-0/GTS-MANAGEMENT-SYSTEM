import "server-only";
import { dedupeDomainSuggestions, isEligibleOrgDomain } from "@/features/universities";
import type { AppLocale } from "@/i18n/routing";
import { requireUser, type StaffSession } from "@/lib/auth";
import { maskIbansInText } from "./ai/sender-class";
import { loadUniversityDomainSets } from "./domain-sets";
import type { AiAttachmentAuditMetaClient } from "./types";

export interface DigestFilterParams { from?: string; to?: string; studentId?: string; category?: string; urgentOnly?: boolean; }
export interface DigestEmailItem {
  id: string; studentId: string; studentName: string; isOwnStudent: boolean;
  subject: string; sender: string; receivedAt: string; category: string | null;
  urgency: string | null; importance: number | null; importanceReason: string | null;
  deadline: string | null; summary: string | null;
  bodyText: string | null; reviewStatus: string | null; autoAppliedCount: number;
  aiAttachmentMeta?: AiAttachmentAuditMetaClient | null;
}
export interface DigestStudentGroup { studentId: string; studentName: string; isOwnStudent: boolean; hasUrgent: boolean; items: DigestEmailItem[]; }
export interface DigestStudentOption { id: string; name: string; }

const optStr = (v: unknown): string | null => (typeof v === "string" ? v : null);

function addItemToGroup(map: Map<string, DigestStudentGroup>, item: DigestEmailItem) {
  const existing = map.get(item.studentId);
  if (existing) {
    existing.items.push(item);
    if (item.urgency === "high") existing.hasUrgent = true;
    return;
  }
  map.set(item.studentId, { studentId: item.studentId, studentName: item.studentName, isOwnStudent: item.isOwnStudent, hasUrgent: item.urgency === "high", items: [item] });
}

function mapDigestItem(r: Record<string, unknown>, stu: { id: string; first_name: string; last_name: string; assigned_to: string }, counts: Map<string, number>, uid: string): DigestEmailItem {
  const id = String(r.id);
  return {
    id, studentId: stu.id, studentName: `${stu.first_name} ${stu.last_name}`.trim(), isOwnStudent: stu.assigned_to === uid,
    subject: String(r.subject ?? ""), sender: String(r.sender ?? ""), receivedAt: String(r.received_at ?? ""),
    category: optStr(r.category), urgency: optStr(r.urgency),
    importance: typeof r.importance === "number" ? r.importance : null,
    importanceReason: optStr(r.importance_reason),
    deadline: optStr(r.deadline),
    summary: optStr(r.summary) ? maskIbansInText(optStr(r.summary)) : null,
    bodyText: optStr(r.body_text) ? maskIbansInText(optStr(r.body_text)) : null,
    reviewStatus: optStr(r.review_status),
    autoAppliedCount: counts.get(id) ?? 0,
    aiAttachmentMeta: (r.ai_attachment_meta as AiAttachmentAuditMetaClient | null | undefined) ?? null,
  };
}

function sortDigestGroups(groupMap: Map<string, DigestStudentGroup>) {
  const groups = [...groupMap.values()].sort((a, b) =>
    a.isOwnStudent !== b.isOwnStudent ? (a.isOwnStudent ? -1 : 1)
    : a.hasUrgent !== b.hasUrgent ? (a.hasUrgent ? -1 : 1)
    : a.studentName.localeCompare(b.studentName),
  );
  for (const g of groups) {
    g.items.sort((a, b) => {
      const impA = a.importance ?? 3;
      const impB = b.importance ?? 3;
      if ((impA >= 4) !== (impB >= 4)) return impA >= 4 ? -1 : 1;
      if ((a.urgency === "high") !== (b.urgency === "high")) return a.urgency === "high" ? -1 : 1;
      if (impA !== impB) return impB - impA;
      return b.receivedAt.localeCompare(a.receivedAt);
    });
  }
  return groups;
}

function buildDigestGroups(rows: Array<Record<string, unknown>>, changeCounts: Map<string, number>, currentUserId: string) {
  const groupMap = new Map<string, DigestStudentGroup>();
  const studentOptions = new Map<string, string>();
  for (const r of rows) {
    const stu = r.students as { id: string; first_name: string; last_name: string; assigned_to: string } | null;
    if (!stu) continue;
    const item = mapDigestItem(r, stu, changeCounts, currentUserId);
    studentOptions.set(stu.id, item.studentName);
    addItemToGroup(groupMap, item);
  }
  const students = [...studentOptions.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  return { groups: sortDigestGroups(groupMap), students };
}

async function fetchAutoAppliedCounts(supabase: StaffSession["supabase"], emailIds: string[]) {
  const counts = new Map<string, number>();
  if (emailIds.length === 0) return counts;
  const { data } = await supabase.from("email_ai_changes").select("email_id").in("email_id", emailIds).eq("applied_by", "ai").is("undone_at", null);
  for (const ch of data ?? []) counts.set(ch.email_id, (counts.get(ch.email_id) ?? 0) + 1);
  return counts;
}

export async function getDailyDigestData(locale: AppLocale, filters: DigestFilterParams) {
  const session = await requireUser({ locale });
  const isAdmin = session.profile.role === "admin";
  const fromIso = filters.from ? `${filters.from}T00:00:00.000Z` : new Date(Date.now() - 86_400_000).toISOString();
  let query = session.supabase
    .from("emails")
    .select("id, student_id, application_id, subject, sender, received_at, category, urgency, importance, importance_reason, deadline, summary, body_text, review_status, ai_attachment_meta, students!inner(id, first_name, last_name, assigned_to, email, application_email)")
    .eq("is_restricted", false).not("student_id", "is", null).gte("received_at", fromIso)
    .order("received_at", { ascending: false }).limit(200);
  if (!isAdmin) query = query.eq("students.assigned_to", session.user.id);
  if (filters.to) query = query.lte("received_at", `${filters.to}T23:59:59.999Z`);
  if (filters.studentId) query = query.eq("student_id", filters.studentId);
  if (filters.category) query = query.eq("category", filters.category);
  if (filters.urgentOnly) query = query.eq("urgency", "high");

  const [{ data }, domainSets] = await Promise.all([
    query,
    loadUniversityDomainSets(session.supabase),
  ]);
  const rows = (data ?? []) as Array<Record<string, unknown>>;
  const changeCounts = await fetchAutoAppliedCounts(session.supabase, rows.map((r) => String(r.id)));
  const { groups, students } = buildDigestGroups(rows, changeCounts, session.user.id);
  const domainSuggestions = dedupeDomainSuggestions(
    rows.filter((r) => {
      const stu = r.students as { email?: string | null; application_email?: string | null } | null;
      return isEligibleOrgDomain({
        senderEmail: optStr(r.sender),
        aiCategory: optStr(r.category),
        linkedUniversityId: optStr(r.application_id),
        studentEmails: [stu?.email, stu?.application_email],
        knownDomains: domainSets.knownDomains,
        dismissedDomains: domainSets.dismissedDomains,
      }) !== null;
    }).map((r) => ({ id: String(r.id), sender: optStr(r.sender), isRestricted: false, aiCategory: optStr(r.category), linkedUniversityId: optStr(r.application_id) })),
    domainSets.knownDomains,
    domainSets.dismissedDomains,
  ).map((d) => ({ domain: d.domain, emailId: d.email.id }));
  return { groups, students, domainSuggestions, isAdmin, totalItems: rows.length, appliedFrom: filters.from ?? fromIso.slice(0, 10), appliedTo: filters.to ?? "" };
}
