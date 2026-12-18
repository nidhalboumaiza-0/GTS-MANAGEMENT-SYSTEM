"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { classifyPendingMatchedEmails } from "./ai/classify-job";
import { resolveMatchingApplicationId } from "./matching";
import {
  assignEmailSchema,
  searchStudentsAssignSchema,
  toggleEmailReadSchema,
  triggerSyncSchema,
} from "./schemas";
import { runEmailSync, type EmailSyncResult } from "./sync";
import type { AssignableStudentOption } from "./types";

export async function toggleEmailReadAction(input: {
  emailId: string;
  read: boolean;
  locale: string;
}): Promise<{ errorKey?: string }> {
  const parsed = toggleEmailReadSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ locale: parsed.data.locale });
  if (parsed.data.read) {
    const { error } = await session.supabase
      .from("email_reads")
      .upsert(
        { email_id: parsed.data.emailId, user_id: session.user.id },
        { onConflict: "email_id,user_id", ignoreDuplicates: true },
      );
    if (error) return { errorKey: "actionFailed" };
  } else {
    const { error } = await session.supabase
      .from("email_reads")
      .delete()
      .eq("email_id", parsed.data.emailId)
      .eq("user_id", session.user.id);
    if (error) return { errorKey: "actionFailed" };
  }

  revalidatePath(`/${parsed.data.locale}/students`);
  revalidatePath(`/${parsed.data.locale}/emails`);
  return {};
}

interface SearchStudentRpcRow {
  id: string;
  first_name: string;
  last_name: string;
  name_ar: string | null;
}

export async function searchStudentsForAssignAction(input: {
  query: string;
}): Promise<{ items: AssignableStudentOption[] }> {
  const parsed = searchStudentsAssignSchema.safeParse(input);
  const queryText = parsed.success ? parsed.data.query : "";
  const session = await requireAdmin();

  const { data, error } = await session.supabase.rpc("search_students", {
    p_tab: "all",
    p_q: queryText || undefined,
    p_page: 1,
    p_page_size: 12,
  });
  if (error || !data) return { items: [] };

  const rows = ((data as { items?: SearchStudentRpcRow[] }).items) ?? [];
  const ids = rows.map((r) => r.id);
  const { data: extraRows } = ids.length
    ? await session.supabase.from("students").select("id, application_email, email, countries(code)").in("id", ids)
    : { data: [] };
  const extraMap = new Map((extraRows ?? []).map((e) => [e.id, e]));

  return {
    items: rows.map((r) => {
      const extra = extraMap.get(r.id);
      const country = extra?.countries as { code?: string } | null;
      return {
        id: r.id,
        fullName: `${r.first_name} ${r.last_name}`.trim(),
        nameAr: r.name_ar,
        applicationEmail: extra?.application_email ?? null,
        personalEmail: extra?.email ?? null,
        countryCode: country?.code ?? "",
      };
    }),
  };
}

async function findMatchingAppForAssign(
  admin: ReturnType<typeof createAdminClient>,
  studentId: string,
  sender: string,
  isRestricted: boolean,
): Promise<string | null> {
  if (isRestricted) return null;
  const [{ data: apps }, { data: unis }] = await Promise.all([
    admin.from("applications").select("id, student_id, university_id, status, applied_on").eq("student_id", studentId),
    admin.from("universities").select("id, email_domains").eq("is_active", true),
  ]);
  return resolveMatchingApplicationId({
    studentId,
    sender,
    applications: (apps ?? []).map((a) => ({ id: a.id, studentId: a.student_id, universityId: a.university_id, status: a.status, appliedOn: a.applied_on })),
    universities: (unis ?? []).map((u) => ({ id: u.id, emailDomains: u.email_domains ?? [] })),
  });
}

export async function assignEmailToStudentAction(input: {
  emailId: string;
  studentId: string;
  locale: string;
}): Promise<{ errorKey?: string }> {
  const parsed = assignEmailSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireAdmin({ locale: parsed.data.locale });
  const admin = createAdminClient();
  const [{ data: emailRow }, { data: studentRow }] = await Promise.all([
    admin.from("emails").select("id, student_id, sender, is_restricted").eq("id", parsed.data.emailId).maybeSingle(),
    admin.from("students").select("id, first_name, last_name").eq("id", parsed.data.studentId).maybeSingle(),
  ]);
  if (!emailRow || !studentRow) return { errorKey: "notFound" };

  const applicationId = await findMatchingAppForAssign(admin, studentRow.id, emailRow.sender, emailRow.is_restricted);
  const { error: updErr } = await admin
    .from("emails")
    .update({ student_id: studentRow.id, application_id: applicationId, matched_by: "manual" })
    .eq("id", emailRow.id);
  if (updErr) return { errorKey: "actionFailed" };

  await session.supabase.rpc("log_activity", {
    p_action: "email_assigned",
    p_entity: "emails",
    p_entity_id: emailRow.id,
    p_student_id: studentRow.id,
    p_details: { student_name: `${studentRow.first_name} ${studentRow.last_name}`.trim(), previous_student_id: emailRow.student_id },
  });

  revalidatePath(`/${parsed.data.locale}/emails`);
  revalidatePath(`/${parsed.data.locale}/students/${studentRow.id}`);
  return {};
}

export async function triggerManualSyncAction(input: {
  locale: string;
}): Promise<{ result?: EmailSyncResult; errorKey?: string }> {
  const parsed = triggerSyncSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireAdmin({ locale: parsed.data.locale });
  const result = await runEmailSync({ triggeredByUserId: session.user.id });
  const classifyResult = await classifyPendingMatchedEmails();

  if (result.runId && classifyResult.processed > 0) {
    const admin = createAdminClient();
    await admin
      .from("sync_runs")
      .update({ summarised: classifyResult.processed, failed: result.failed + classifyResult.failed })
      .eq("id", result.runId);
  }

  await session.supabase.rpc("log_activity", {
    p_action: "email_sync_run",
    p_entity: "sync_runs",
    p_entity_id: result.runId,
    p_details: {
      status: result.status,
      fetched: result.fetched,
      matched: result.matched,
      unmatched: result.unmatched,
      restricted: result.restricted,
      summarised: classifyResult.processed,
      pruned: result.pruned,
    },
  });

  revalidatePath(`/${parsed.data.locale}/config/inbox`);
  revalidatePath(`/${parsed.data.locale}/emails`);
  revalidatePath(`/${parsed.data.locale}/emails/to-check`);
  revalidatePath(`/${parsed.data.locale}/students`);
  revalidatePath(`/${parsed.data.locale}`, "layout");
  return { result };
}
