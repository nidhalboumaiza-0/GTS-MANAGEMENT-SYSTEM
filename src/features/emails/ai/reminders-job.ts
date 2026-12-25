import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";
import {
  createNotificationsBatch,
  getAdminRecipientIds,
  getStudentNotificationRecipients,
} from "@/lib/notifications/server";

export interface RemindersJobResult {
  reminders3d: number;
  reminders1d: number;
  digestSent: number;
  emailDigestSkippedReason: string;
}

function formatTunisDate(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Tunis",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function addDaysToYmd(ymd: string, days: number): string {
  const base = new Date(`${ymd}T12:00:00Z`);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

function isDigestWindowOpen(date: Date): boolean {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Tunis",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const hour = Number.parseInt(parts.find((p) => p.type === "hour")?.value ?? "0", 10);
  const minute = Number.parseInt(parts.find((p) => p.type === "minute")?.value ?? "0", 10);
  // B4: Ready before 08:00 Tunis when scheduled at 07:50 Africa/Tunis.
  return hour >= 8 || (hour === 7 && minute >= 45);
}

function pickDueReminderKind(
  dueDate: string,
  in1Day: string,
  sent3d: string | null,
  sent1d: string | null,
): "deadline_1d" | "deadline_3d" | null {
  if (dueDate <= in1Day && !sent1d) return "deadline_1d";
  if (dueDate > in1Day && !sent3d) return "deadline_3d";
  return null;
}

function formatStudentReminderName(students: unknown): string {
  const stu = students as { first_name?: string; last_name?: string } | null;
  const full = `${stu?.first_name ?? ""} ${stu?.last_name ?? ""}`.trim();
  return full || "Étudiant";
}

async function sendDueTaskReminder(params: {
  admin: SupabaseClient<Database>;
  task: { id: string; student_id: string; title: string; due_date: string; reminder_3d_sent_at: string | null; reminder_1d_sent_at: string | null; students: unknown };
  in1Day: string;
  nowIso: string;
}): Promise<{ sent3d: number; sent1d: number }> {
  const { task } = params;
  const type = pickDueReminderKind(task.due_date, params.in1Day, task.reminder_3d_sent_at, task.reminder_1d_sent_at);
  if (!type) return { sent3d: 0, sent1d: 0 };

  const { recipientIds } = await getStudentNotificationRecipients(params.admin, task.student_id);
  if (recipientIds.length === 0) return { sent3d: 0, sent1d: 0 };

  const studentName = formatStudentReminderName(task.students);
  const prefix = type === "deadline_1d" ? "Échéance dans 1 jour" : "Échéance dans 3 jours";
  const inserted = await createNotificationsBatch(
    params.admin,
    recipientIds.map((userId) => ({
      userId,
      studentId: task.student_id,
      taskId: task.id,
      type,
      title: `${prefix} : ${studentName}`,
      body: `${task.title} (${task.due_date})`,
      link: `/students/${task.student_id}`,
      isImportant: true,
      dedupeKey: `task:${task.id}:${type}`,
    })),
  );
  await params.admin.from("student_tasks").update(type === "deadline_1d" ? { reminder_1d_sent_at: params.nowIso } : { reminder_3d_sent_at: params.nowIso }).eq("id", task.id);
  const sent = inserted > 0 ? 1 : 0;
  return { sent3d: type === "deadline_3d" ? sent : 0, sent1d: type === "deadline_1d" ? sent : 0 };
}

async function processDeadlineReminders(
  admin: SupabaseClient<Database>,
  now: Date,
): Promise<{ reminders3d: number; reminders1d: number }> {
  const todayTunis = formatTunisDate(now);
  const in1Day = addDaysToYmd(todayTunis, 1);
  const in3Days = addDaysToYmd(todayTunis, 3);

  const { data: openTasks } = await admin
    .from("student_tasks")
    .select("id, student_id, title, due_date, reminder_3d_sent_at, reminder_1d_sent_at, students(first_name, last_name)")
    .is("done_at", null)
    .not("due_date", "is", null)
    .gte("due_date", todayTunis)
    .lte("due_date", in3Days);

  let reminders3d = 0;
  let reminders1d = 0;
  const nowIso = now.toISOString();

  for (const task of openTasks ?? []) {
    if (!task.due_date) continue;
    const res = await sendDueTaskReminder({ admin, task: { ...task, due_date: task.due_date }, in1Day, nowIso });
    reminders3d += res.sent3d;
    reminders1d += res.sent1d;
  }

  return { reminders3d, reminders1d };
}

async function processDailyDigest(admin: SupabaseClient<Database>, now: Date, forceDigest: boolean): Promise<number> {
  if (!forceDigest && !isDigestWindowOpen(now)) return 0;

  const todayTunis = formatTunisDate(now);
  const sinceIso = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();

  const [staffRes, emailsRes, tasksRes, adminIds] = await Promise.all([
    admin.from("profiles").select("id").eq("is_active", true),
    admin.from("emails").select("id, review_status, students(assigned_to)").gte("created_at", sinceIso).not("student_id", "is", null).eq("is_restricted", false),
    admin.from("student_tasks").select("id, students(assigned_to)").gte("created_at", sinceIso).is("done_at", null),
    getAdminRecipientIds(admin),
  ]);

  const activeAdmins = new Set(adminIds);
  const digestRows: Parameters<typeof createNotificationsBatch>[1] = [];

  for (const profile of staffRes.data ?? []) {
    const isAdmin = activeAdmins.has(profile.id);
    const matchingEmails = (emailsRes.data ?? []).filter((e) => isAdmin || (e.students as { assigned_to?: string } | null)?.assigned_to === profile.id);
    const toCheckCount = matchingEmails.filter((e) => e.review_status === "to_check").length;
    const tasksCount = (tasksRes.data ?? []).filter((t) => isAdmin || (t.students as { assigned_to?: string } | null)?.assigned_to === profile.id).length;
    if (matchingEmails.length === 0 && tasksCount === 0) continue;

    digestRows.push({
      userId: profile.id,
      type: "daily_digest",
      title: `Résumé quotidien (${todayTunis})`,
      body: `${matchingEmails.length} e-mails, ${toCheckCount} à vérifier, ${tasksCount} tâches ouvertes`,
      link: "/digest",
      isImportant: toCheckCount > 0,
      dedupeKey: `daily_digest:${todayTunis}`,
    });
  }

  return createNotificationsBatch(admin, digestRows);
}

export async function runRemindersAndDigestJob(opts: {
  admin?: SupabaseClient<Database>;
  now?: Date;
  forceDigest?: boolean;
} = {}): Promise<RemindersJobResult> {
  const admin = opts.admin ?? createAdminClient();
  const now = opts.now ?? new Date();
  const { reminders3d, reminders1d } = await processDeadlineReminders(admin, now);
  const digestSent = await processDailyDigest(admin, now, Boolean(opts.forceDigest));

  return {
    reminders3d,
    reminders1d,
    digestSent,
    emailDigestSkippedReason: "No outbound mail sender configured (v1 in-app digest only)",
  };
}
