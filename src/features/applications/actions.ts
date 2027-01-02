"use server";

import { revalidatePath } from "next/cache";
import { TRAINING_CENTER_KIND } from "@/features/universities";
import { routing } from "@/i18n/routing";
import { requireUser, type StaffSession } from "@/lib/auth";
import {
  confirmApplicationDecisionSchema,
  createApplicationSchema,
  deleteApplicationSchema,
  updateApplicationDocumentsSchema,
  updateApplicationStatusSchema,
  type ApplicationActionErrorKey,
} from "./schemas";

function revalidateAppPaths(studentId: string, universityId?: string) {
  for (const loc of routing.locales) {
    revalidatePath(`/${loc}/students/${studentId}`);
    revalidatePath(`/${loc}/universities`);
    if (universityId) {
      revalidatePath(`/${loc}/universities/${universityId}`);
      revalidatePath(`/${loc}/training-centres/${universityId}`);
    }
  }
}

export async function verifyStudentEditable(
  session: StaffSession,
  studentId: string,
): Promise<{ ok: true } | { ok: false; errorKey: ApplicationActionErrorKey }> {
  const { data: student } = await session.supabase
    .from("students")
    .select("id, assigned_to, status")
    .eq("id", studentId)
    .maybeSingle();
  if (!student) return { ok: false, errorKey: "notFound" };

  const isAdmin = session.profile.role === "admin";
  const canEdit = isAdmin || (student.assigned_to === session.user.id && student.status !== "archived");
  return canEdit ? { ok: true } : { ok: false, errorKey: "forbidden" };
}

async function loadEditableApplication(session: StaffSession, applicationId: string) {
  const { data: app } = await session.supabase
    .from("applications")
    .select("id, student_id, university_id, applied_on")
    .eq("id", applicationId)
    .maybeSingle();
  if (!app) return { ok: false as const, errorKey: "notFound" as const };
  const access = await verifyStudentEditable(session, app.student_id);
  return access.ok ? { ok: true as const, app } : { ok: false as const, errorKey: access.errorKey };
}

function buildApplicationInsert(d: ReturnType<typeof createApplicationSchema.parse>, userId: string) {
  return {
    student_id: d.studentId,
    university_id: d.universityId,
    program_id: d.programId || null,
    platform_id: d.platformId || null,
    applied_on: d.appliedOn,
    is_free: d.isFree,
    expected_fee_amount: d.isFree ? null : d.expectedFeeAmount,
    expected_fee_currency: d.isFree ? null : d.expectedFeeCurrency,
    status: d.status,
    note: d.note.trim() || null,
    created_by: userId,
  };
}

async function checkTrainingCentreVisaRisk(
  session: StaffSession,
  universityId: string,
  acknowledged: boolean,
): Promise<{ ok: true; riskInfo: { studentVisa: string; acceptsNonEu: string } | null } | { ok: false; errorKey: ApplicationActionErrorKey }> {
  const { data: target } = await session.supabase
    .from("universities")
    .select("kind")
    .eq("id", universityId)
    .maybeSingle();
  if (!target || target.kind !== TRAINING_CENTER_KIND) return { ok: true, riskInfo: null };

  const sb = session.supabase as unknown as {
    from: (t: string) => {
      select: (c: string) => { eq: (k: string, v: string) => { maybeSingle: () => Promise<{ data: { student_visa: string; accepts_non_eu: string } | null }> } };
    };
  };
  const { data: det } = await sb.from("training_center_details").select("student_visa, accepts_non_eu").eq("university_id", universityId).maybeSingle();
  const isRisky = det?.student_visa === "no" || det?.accepts_non_eu === "no";
  if (!isRisky) return { ok: true, riskInfo: null };
  if (!acknowledged) return { ok: false, errorKey: "visaRiskAckRequired" };
  return { ok: true, riskInfo: { studentVisa: det.student_visa, acceptsNonEu: det.accepts_non_eu } };
}

export async function createApplicationAction(input: unknown): Promise<{
  ok?: boolean;
  applicationId?: string;
  errorKey?: ApplicationActionErrorKey;
}> {
  const parsed = createApplicationSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const d = parsed.data;
  const session = await requireUser({ mode: "action", locale: d.locale });
  const access = await verifyStudentEditable(session, d.studentId);
  if (!access.ok) return { errorKey: access.errorKey };

  const visaCheck = await checkTrainingCentreVisaRisk(session, d.universityId, d.acknowledgedVisaRisk);
  if (!visaCheck.ok) return { errorKey: visaCheck.errorKey };

  const { data: created, error } = await session.supabase
    .from("applications")
    .insert(buildApplicationInsert(d, session.user.id))
    .select("id")
    .single();
  if (error || !created) return { errorKey: error?.code === "23505" ? "duplicateApplication" : "actionFailed" };

  if (visaCheck.riskInfo) {
    await session.supabase.rpc("log_activity", {
      p_action: "application_visa_risk_acknowledged",
      p_entity: "applications",
      p_entity_id: created.id,
      p_student_id: d.studentId,
      p_details: {
        university_id: d.universityId,
        student_visa: visaCheck.riskInfo.studentVisa,
        accepts_non_eu: visaCheck.riskInfo.acceptsNonEu,
      },
    });
  }

  const uniqueDocIds = [...new Set(d.documentTypeIds)];
  if (uniqueDocIds.length > 0) {
    await session.supabase.from("application_documents").insert(
      uniqueDocIds.map((document_type_id) => ({ application_id: created.id, document_type_id, sent_on: d.appliedOn })),
    );
  }
  revalidateAppPaths(d.studentId, d.universityId);
  return { ok: true, applicationId: created.id };
}

export async function updateApplicationStatusAction(input: unknown): Promise<{
  ok?: boolean;
  errorKey?: ApplicationActionErrorKey;
}> {
  const parsed = updateApplicationStatusSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const res = await loadEditableApplication(session, parsed.data.applicationId);
  if (!res.ok) return { errorKey: res.errorKey };

  const { error } = await session.supabase
    .from("applications")
    .update({
      status: parsed.data.status,
      status_confirmed_at: new Date().toISOString(),
      status_confirmed_by: session.user.id,
    })
    .eq("id", res.app.id);
  if (error) return { errorKey: "actionFailed" };

  revalidateAppPaths(res.app.student_id, res.app.university_id);
  return { ok: true };
}

export async function confirmApplicationDecisionAction(input: unknown): Promise<{
  ok?: boolean;
  errorKey?: ApplicationActionErrorKey;
}> {
  const parsed = confirmApplicationDecisionSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const res = await loadEditableApplication(session, parsed.data.applicationId);
  if (!res.ok) return { errorKey: res.errorKey };

  const { error } = await session.supabase
    .from("applications")
    .update({
      status_confirmed_at: new Date().toISOString(),
      status_confirmed_by: session.user.id,
    })
    .eq("id", res.app.id);
  if (error) return { errorKey: "actionFailed" };

  await session.supabase.rpc("log_activity", {
    p_action: "application_decision_confirmed",
    p_entity: "applications",
    p_entity_id: res.app.id,
    p_student_id: res.app.student_id,
    p_details: { university_id: res.app.university_id },
  });

  revalidateAppPaths(res.app.student_id, res.app.university_id);
  return { ok: true };
}

export async function updateApplicationDocumentsAction(input: unknown): Promise<{
  ok?: boolean;
  errorKey?: ApplicationActionErrorKey;
}> {
  const parsed = updateApplicationDocumentsSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const res = await loadEditableApplication(session, parsed.data.applicationId);
  if (!res.ok) return { errorKey: res.errorKey };

  const uniqueDocIds = [...new Set(parsed.data.documentTypeIds)];
  const { error } = await session.supabase.rpc("save_application_documents", {
    p_application_id: res.app.id,
    p_document_type_ids: uniqueDocIds,
  });
  if (error) return { errorKey: "actionFailed" };

  revalidateAppPaths(res.app.student_id, res.app.university_id);
  return { ok: true };
}

export async function deleteApplicationAction(input: unknown): Promise<{
  ok?: boolean;
  errorKey?: ApplicationActionErrorKey;
}> {
  const parsed = deleteApplicationSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const res = await loadEditableApplication(session, parsed.data.applicationId);
  if (!res.ok) return { errorKey: res.errorKey };

  const { error } = await session.supabase.from("applications").delete().eq("id", res.app.id);
  if (error) return { errorKey: "actionFailed" };

  revalidateAppPaths(res.app.student_id, res.app.university_id);
  return { ok: true };
}
