"use server";

import { requireUser } from "@/lib/auth";
import { getStudentEmailsData } from "./queries-student";
import {
  loadStudentEmailsSchema,
  markStudentEmailsReadSchema,
  MAX_READ_BATCH,
  setEmailsReadSchema,
} from "./schemas";
import type { StudentEmailsBundle, StudentMailFilter } from "./types";

/*
 * Read markers never call revalidatePath: the screen changes on the click (see read-store.ts), and
 * reloading the whole student page for one marker is what made the button look dead.
 */

export interface SetEmailsReadResult {
  errorKey?: string;
  savedAt?: string;
}

type Session = Awaited<ReturnType<typeof requireUser>>;

async function insertReadMarkers(session: Session, emailIds: string[]): Promise<boolean> {
  const { error } = await session.supabase.from("email_reads").upsert(
    emailIds.map((email_id) => ({ email_id, user_id: session.user.id })),
    { onConflict: "email_id,user_id", ignoreDuplicates: true },
  );
  return !error;
}

export async function setEmailsReadAction(input: {
  emailIds: string[];
  read: boolean;
  locale: string;
}): Promise<SetEmailsReadResult> {
  const parsed = setEmailsReadSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const { emailIds, read, locale } = parsed.data;

  const session = await requireUser({ locale, mode: "action" });
  if (read) {
    if (!(await insertReadMarkers(session, emailIds))) return { errorKey: "actionFailed" };
  } else {
    const { error } = await session.supabase
      .from("email_reads")
      .delete()
      .in("email_id", emailIds)
      .eq("user_id", session.user.id);
    if (error) return { errorKey: "actionFailed" };
  }
  return { savedAt: new Date().toISOString() };
}

/** Marks every unread email of the student as read for the current user; returns the ids so it can be undone. */
export async function markStudentEmailsReadAction(input: {
  studentId: string;
  locale: string;
}): Promise<SetEmailsReadResult & { emailIds?: string[] }> {
  const parsed = markStudentEmailsReadSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { data, error } = await session.supabase
    .from("emails")
    .select("id, email_reads(id)")
    .eq("student_id", parsed.data.studentId)
    .eq("is_restricted", false)
    .is("email_reads", null)
    .order("received_at", { ascending: false })
    .limit(MAX_READ_BATCH);
  if (error) return { errorKey: "actionFailed" };

  const emailIds = data.map((row) => row.id);
  if (emailIds.length > 0 && !(await insertReadMarkers(session, emailIds))) return { errorKey: "actionFailed" };
  return { emailIds, savedAt: new Date().toISOString() };
}

/** Reloads only the emails list (filter or page change), never the other sections of the student page. */
export async function loadStudentEmailsAction(input: {
  studentId: string;
  filter: StudentMailFilter;
  page: number;
  locale: string;
}): Promise<{ errorKey?: string; bundle?: StudentEmailsBundle }> {
  const parsed = loadStudentEmailsSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const { studentId, filter, page, locale } = parsed.data;
  const bundle = await getStudentEmailsData(locale, studentId, { filter, page });
  return bundle.failed ? { errorKey: "actionFailed" } : { bundle };
}
