"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { routing } from "@/i18n/routing";
import { requireUser } from "@/lib/auth";
import { verifyStudentEditable } from "./actions";
import {
  deleteStudentPaymentSchema,
  finalizeFeeReceiptUploadSchema,
  prepareFeeReceiptUploadSchema,
  recordApplicationFeeSchema,
  recordStudentPaymentSchema,
  signedFeeReceiptSchema,
  type ApplicationActionErrorKey,
} from "./schemas";

const STORAGE_BUCKET = "student-files";
const SIGNED_URL_TTL_SECONDS = 60;

function revalidateStudentFinance(studentId: string) {
  for (const loc of routing.locales) {
    revalidatePath(`/${loc}/students/${studentId}`);
  }
}

export async function recordApplicationFeeAction(input: unknown): Promise<{
  ok?: boolean;
  feeId?: string;
  studentId?: string;
  errorKey?: ApplicationActionErrorKey;
}> {
  const parsed = recordApplicationFeeSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const d = parsed.data;
  const session = await requireUser({ mode: "action", locale: d.locale });
  const { data: app } = await session.supabase
    .from("applications")
    .select("id, student_id")
    .eq("id", d.applicationId)
    .maybeSingle();
  if (!app) return { errorKey: "notFound" };

  const access = await verifyStudentEditable(session, app.student_id);
  if (!access.ok) return { errorKey: access.errorKey };

  const { data: inserted, error } = await session.supabase
    .from("application_fees")
    .insert({
      application_id: app.id,
      student_id: app.student_id,
      amount: d.amount,
      currency: d.currency,
      paid_on: d.paidOn,
      paid_by: session.user.id,
      recorded_by: session.user.id,
    })
    .select("id")
    .single();

  if (error || !inserted) return { errorKey: "actionFailed" };
  revalidateStudentFinance(app.student_id);
  return { ok: true, feeId: inserted.id, studentId: app.student_id };
}

export async function prepareFeeReceiptUploadAction(input: unknown): Promise<{
  ok?: boolean;
  signedUrl?: string;
  storagePath?: string;
  errorKey?: ApplicationActionErrorKey;
}> {
  const parsed = prepareFeeReceiptUploadSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const d = parsed.data;
  const session = await requireUser({ mode: "action", locale: d.locale });
  const { data: fee } = await session.supabase
    .from("application_fees")
    .select("id, student_id")
    .eq("id", d.feeId)
    .maybeSingle();
  if (!fee) return { errorKey: "notFound" };

  const access = await verifyStudentEditable(session, fee.student_id);
  if (!access.ok) return { errorKey: access.errorKey };

  const storagePath = `${fee.student_id}/fees/${fee.id}/${crypto.randomUUID()}.${d.ext}`;
  const { data, error } = await session.supabase.storage
    .from(STORAGE_BUCKET)
    .createSignedUploadUrl(storagePath);

  if (error || !data?.signedUrl) return { errorKey: "storageError" };
  return { ok: true, signedUrl: data.signedUrl, storagePath: data.path };
}

export async function finalizeFeeReceiptUploadAction(input: unknown): Promise<{
  ok?: boolean;
  errorKey?: ApplicationActionErrorKey;
}> {
  const parsed = finalizeFeeReceiptUploadSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const d = parsed.data;
  const session = await requireUser({ mode: "action", locale: d.locale });
  const { data: fee } = await session.supabase
    .from("application_fees")
    .select("id, student_id, receipt_path")
    .eq("id", d.feeId)
    .maybeSingle();
  if (!fee) return { errorKey: "notFound" };

  const access = await verifyStudentEditable(session, fee.student_id);
  if (!access.ok) return { errorKey: access.errorKey };
  if (!d.storagePath.startsWith(`${fee.student_id}/fees/${fee.id}/`)) {
    return { errorKey: "invalidInput" };
  }

  const oldPath = fee.receipt_path;
  const { error } = await session.supabase
    .from("application_fees")
    .update({ receipt_path: d.storagePath })
    .eq("id", fee.id);

  if (error) {
    await session.supabase.storage.from(STORAGE_BUCKET).remove([d.storagePath]);
    return { errorKey: "actionFailed" };
  }

  if (oldPath && oldPath !== d.storagePath) {
    await session.supabase.storage.from(STORAGE_BUCKET).remove([oldPath]);
  }
  revalidateStudentFinance(fee.student_id);
  return { ok: true };
}

export async function createFeeReceiptSignedUrlAction(input: unknown): Promise<{
  ok?: boolean;
  signedUrl?: string;
  fileName?: string;
  errorKey?: ApplicationActionErrorKey;
}> {
  const parsed = signedFeeReceiptSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const d = parsed.data;
  const session = await requireUser({ mode: "action", locale: d.locale });
  const { data: fee } = await session.supabase
    .from("application_fees")
    .select("id, student_id, receipt_path, amount, currency, paid_on")
    .eq("id", d.feeId)
    .maybeSingle();
  if (!fee || !fee.receipt_path) return { errorKey: "notFound" };

  const ext = fee.receipt_path.split(".").pop() ?? "pdf";
  const fileName = `fee-receipt-${fee.paid_on}-${fee.currency}.${ext}`;
  const { data: signedData, error: signErr } = await session.supabase.storage
    .from(STORAGE_BUCKET)
    .createSignedUrl(
      fee.receipt_path,
      SIGNED_URL_TTL_SECONDS,
      d.mode === "download" ? { download: fileName } : undefined,
    );
  if (signErr || !signedData?.signedUrl) return { errorKey: "storageError" };

  await session.supabase.rpc("log_activity", {
    p_action: d.mode === "preview" ? "fee_receipt_view" : "fee_receipt_download",
    p_entity: "application_fees",
    p_entity_id: fee.id,
    p_student_id: fee.student_id,
    p_details: { amount: fee.amount, currency: fee.currency, paid_on: fee.paid_on },
  });

  return { ok: true, signedUrl: signedData.signedUrl, fileName };
}

export async function recordStudentPaymentAction(input: unknown): Promise<{
  ok?: boolean;
  paymentId?: string;
  errorKey?: ApplicationActionErrorKey;
}> {
  const parsed = recordStudentPaymentSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const d = parsed.data;
  const session = await requireUser({ mode: "action", locale: d.locale });
  const access = await verifyStudentEditable(session, d.studentId);
  if (!access.ok) return { errorKey: access.errorKey };

  const { data: inserted, error } = await session.supabase
    .from("student_payments")
    .insert({
      student_id: d.studentId,
      amount: d.amount,
      currency: d.currency,
      received_on: d.receivedOn,
      note: d.note.trim() || null,
      recorded_by: session.user.id,
    })
    .select("id")
    .single();
  if (error || !inserted) return { errorKey: "actionFailed" };

  revalidateStudentFinance(d.studentId);
  return { ok: true, paymentId: inserted.id };
}

export async function deleteStudentPaymentAction(input: unknown): Promise<{
  ok?: boolean;
  errorKey?: ApplicationActionErrorKey;
}> {
  const parsed = deleteStudentPaymentSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireUser({ mode: "action", locale: parsed.data.locale });
  const { data: payment } = await session.supabase
    .from("student_payments")
    .select("id, student_id")
    .eq("id", parsed.data.paymentId)
    .maybeSingle();
  if (!payment) return { errorKey: "notFound" };

  const access = await verifyStudentEditable(session, payment.student_id);
  if (!access.ok) return { errorKey: access.errorKey };

  const { error } = await session.supabase.from("student_payments").delete().eq("id", payment.id);
  if (error) return { errorKey: "actionFailed" };

  revalidateStudentFinance(payment.student_id);
  return { ok: true };
}
