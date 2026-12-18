import "server-only";
import type { AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth";
import type { NotificationItem, NotificationsSummary } from "./types";

export async function getNotificationsSummary(
  locale: AppLocale,
  limit = 20,
): Promise<NotificationsSummary> {
  const session = await requireUser({ locale });

  const [listRes, countRes] = await Promise.all([
    session.supabase
      .from("notifications")
      .select("id, student_id, email_id, task_id, type, title, body, link, is_important, read_at, created_at")
      .eq("user_id", session.user.id)
      .order("created_at", { ascending: false })
      .limit(limit),
    session.supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", session.user.id)
      .is("read_at", null),
  ]);

  const items: NotificationItem[] = (listRes.data ?? []).map((r) => ({
    id: r.id,
    studentId: r.student_id,
    emailId: r.email_id,
    taskId: r.task_id,
    type: r.type,
    title: r.title,
    body: r.body,
    link: r.link,
    isImportant: r.is_important,
    readAt: r.read_at,
    createdAt: r.created_at,
  }));

  return {
    items,
    unreadCount: countRes.count ?? 0,
  };
}
