import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getAiMonthlyBudgetStatus } from "@/lib/ai";
import {
  createNotificationsBatch,
  getAdminRecipientIds,
  getStudentNotificationRecipients,
} from "@/lib/notifications/server";
import type { Database } from "@/lib/supabase/database.types";
import { studentEmailHref } from "../mail-params";
import type { EmailClassificationOutput } from "./schemas";
import { maskIbansInText } from "./sender-class";

export interface PendingEmailRow {
  id: string;
  student_id: string;
  application_id: string | null;
  sender: string;
  sender_name: string | null;
  subject: string;
  body_text: string | null;
  received_at: string;
  is_restricted: boolean;
  ai_attempts: number;
  attachments?: unknown;
  imap_uid?: number | null;
}

export async function emitBudgetNotificationsIfNeeded(admin: SupabaseClient<Database>, paused: boolean) {
  const status = await getAiMonthlyBudgetStatus(admin);
  if (!status.isWarning80 && !paused) return;
  const adminIds = await getAdminRecipientIds(admin);
  if (adminIds.length === 0) return;

  const monthTag = status.monthStart.slice(0, 7);
  if (paused) {
    await createNotificationsBatch(
      admin,
      adminIds.map((userId) => ({
        userId,
        type: "ai_paused_100",
        title: "IA en pause : budget mensuel atteint",
        body: `${status.percentUsed}%`,
        link: "/config/ai-usage",
        isImportant: true,
        dedupeKey: `ai_paused_100:${monthTag}`,
      })),
    );
  } else if (status.isWarning80) {
    await createNotificationsBatch(
      admin,
      adminIds.map((userId) => ({
        userId,
        type: "ai_budget_80",
        title: "Budget IA à 80 % ou plus",
        body: `${status.percentUsed}%`,
        link: "/config/ai-usage",
        isImportant: true,
        dedupeKey: `ai_budget_80:${monthTag}`,
      })),
    );
  }
}

export async function loadStudentEmailContext(admin: SupabaseClient<Database>, studentId: string) {
  const [studentRes, appsRes, visaRes, docsRes] = await Promise.all([
    admin.from("students").select("id, first_name, last_name, email, application_email").eq("id", studentId).single(),
    admin.from("applications").select("id, status, university_id, universities!applications_university_id_fkey(name, kind, email_domains), university_programs(name)").eq("student_id", studentId),
    admin.from("student_files").select("id").eq("student_id", studentId).eq("kind", "visa").limit(1),
    admin.from("document_types").select("code, name_fr").eq("is_active", true).order("sort_order", { ascending: true }),
  ]);

  const student = studentRes.data;
  const fullName = student ? `${student.first_name} ${student.last_name}`.trim() : "";
  const universityDomains = new Set<string>();
  const applications = (appsRes.data ?? []).map((a) => {
    const uni = a.universities as { name?: string; kind?: string; email_domains?: string[] | null } | null;
    for (const d of uni?.email_domains ?? []) universityDomains.add(d);
    const prog = a.university_programs as { name?: string } | null;
    return {
      id: a.id,
      universityId: a.university_id,
      universityName: uni?.name ?? "Institution",
      institutionKind: (uni?.kind === "training_center" ? "training_center" : "university") as "university" | "training_center",
      programName: prog?.name ?? null,
      status: a.status,
    };
  });

  return {
    firstName: student?.first_name ?? "Student",
    fullName,
    studentEmails: [student?.email, student?.application_email].filter((v): v is string => Boolean(v)),
    universityDomains: [...universityDomains],
    applications,
    hasVisaFile: (visaRes.data ?? []).length > 0,
    documentTypeCodes: (docsRes.data ?? []).map((d) => ({ code: d.code, nameFr: d.name_fr })),
  };
}

function isLowNoiseMarketingEmail(classification: EmailClassificationOutput, createdDocumentTask: boolean): boolean {
  const imp = classification.importance ?? 3;
  return imp === 1 && !createdDocumentTask && (classification.type === "info" || classification.type === "other");
}

function outcomeNotifMeta(autoApplied: boolean, createdDocumentTask: boolean) {
  if (!autoApplied) return { notifType: "email_to_check" as const, prefix: "E-mail à vérifier" };
  return createdDocumentTask
    ? { notifType: "documents_requested" as const, prefix: "Documents demandés par e-mail" }
    : { notifType: "email_auto_applied" as const, prefix: "Mise à jour automatique par IA" };
}

export async function emitOutcomeNotifications(params: {
  admin: SupabaseClient<Database>;
  emailId: string;
  studentId: string;
  studentName: string;
  subject: string;
  classification: EmailClassificationOutput;
  autoApplied: boolean;
  createdDocumentTask: boolean;
}) {
  if (isLowNoiseMarketingEmail(params.classification, params.createdDocumentTask)) return;
  const { recipientIds } = await getStudentNotificationRecipients(params.admin, params.studentId);
  if (recipientIds.length === 0) return;

  const imp = params.classification.importance ?? 3;
  const link = params.autoApplied ? studentEmailHref(params.studentId, params.emailId) : "/emails/to-check";
  const { notifType, prefix } = outcomeNotifMeta(params.autoApplied, params.createdDocumentTask);
  const impTag = imp >= 4 ? `[${imp}/5] ` : "";
  const isImportant = imp >= 4 || params.classification.urgency === "high" || !params.autoApplied || params.createdDocumentTask;

  await createNotificationsBatch(
    params.admin,
    recipientIds.map((userId) => ({
      userId,
      studentId: params.studentId,
      emailId: params.emailId,
      type: notifType,
      title: `${impTag}${prefix} : ${params.studentName}`,
      body: maskIbansInText(params.classification.summary || params.subject),
      link,
      isImportant,
      dedupeKey: `email:${params.emailId}:${notifType}`,
    })),
  );
}

export async function emitManualAttachmentNotification(params: {
  admin: SupabaseClient<Database>;
  emailId: string;
  studentId: string;
  studentName: string;
  skippedCount: number;
}) {
  const { recipientIds } = await getStudentNotificationRecipients(params.admin, params.studentId);
  if (recipientIds.length === 0) return;
  await createNotificationsBatch(
    params.admin,
    recipientIds.map((userId) => ({
      userId,
      studentId: params.studentId,
      emailId: params.emailId,
      type: "email_to_check",
      title: `Pièce jointe à vérifier manuellement : ${params.studentName}`,
      body: `${params.skippedCount}`,
      link: "/emails/to-check",
      isImportant: true,
      dedupeKey: `email:${params.emailId}:attachment_manual_check`,
    })),
  );
}

export async function markBudgetPausedEmail(
  admin: SupabaseClient<Database>,
  row: PendingEmailRow,
  studentFullName: string,
) {
  await admin
    .from("emails")
    .update({
      review_status: "to_check",
      ai_status: "pending",
      ai_error: "AI paused",
      last_error: "AI paused",
    })
    .eq("id", row.id);

  const { recipientIds } = await getStudentNotificationRecipients(admin, row.student_id);
  await createNotificationsBatch(
    admin,
    recipientIds.map((userId) => ({
      userId,
      studentId: row.student_id,
      emailId: row.id,
      type: "email_to_check",
      title: `IA en pause — à vérifier : ${studentFullName}`,
      body: row.subject || null,
      link: "/emails/to-check",
      isImportant: true,
      dedupeKey: `email:${row.id}:paused`,
    })),
  );
}

export async function markFailedFinalEmail(
  admin: SupabaseClient<Database>,
  row: PendingEmailRow,
  studentFullName: string,
  errorMsg: string,
) {
  const nextAttempts = row.ai_attempts + 1;
  await admin
    .from("emails")
    .update({
      ai_status: "failed_final",
      review_status: "to_check",
      ai_error: errorMsg,
      last_error: errorMsg,
      ai_attempts: nextAttempts,
    })
    .eq("id", row.id);

  const { recipientIds } = await getStudentNotificationRecipients(admin, row.student_id);
  await createNotificationsBatch(
    admin,
    recipientIds.map((userId) => ({
      userId,
      studentId: row.student_id,
      emailId: row.id,
      type: "email_to_check",
      title: `Lecture IA impossible — à vérifier : ${studentFullName}`,
      body: errorMsg,
      link: "/emails/to-check",
      isImportant: true,
      dedupeKey: `email:${row.id}:failed_final`,
    })),
  );
}
