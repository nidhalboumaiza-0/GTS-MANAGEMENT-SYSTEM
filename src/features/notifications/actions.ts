"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";

const markOneSchema = z.object({
  notificationId: z.string().uuid(),
  locale: z.enum(["fr", "en", "ar"]),
});

const markAllSchema = z.object({
  locale: z.enum(["fr", "en", "ar"]),
});

export async function markNotificationReadAction(input: {
  notificationId: string;
  locale: string;
}): Promise<{ errorKey?: string }> {
  const parsed = markOneSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { error } = await session.supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", parsed.data.notificationId)
    .eq("user_id", session.user.id)
    .is("read_at", null);

  if (error) return { errorKey: "actionFailed" };
  revalidatePath(`/${parsed.data.locale}`, "layout");
  return {};
}

export async function markAllNotificationsReadAction(input: {
  locale: string;
}): Promise<{ errorKey?: string }> {
  const parsed = markAllSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { error } = await session.supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", session.user.id)
    .is("read_at", null);

  if (error) return { errorKey: "actionFailed" };
  revalidatePath(`/${parsed.data.locale}`, "layout");
  return {};
}
