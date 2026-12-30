"use server";

import { requireUser } from "@/lib/auth";
import type { AppLocale } from "@/i18n/routing";
import {
  portalApplicationsResponseSchema,
  portalDocumentsResponseSchema,
  portalHomeResponseSchema,
  portalProfileResponseSchema,
  portalVisaResponseSchema,
} from "./schemas";

export async function previewStudentPortalAction(input: { studentId: string; locale: AppLocale }) {
  const session = await requireUser({ locale: input.locale, mode: "action" });
  const { data, error } = await session.supabase.rpc("staff_preview_student_portal", {
    p_student_id: input.studentId,
  });
  if (error || !data || typeof data !== "object") return { ok: false as const };
  const raw = data as Record<string, unknown>;
  return {
    ok: true as const,
    home: portalHomeResponseSchema.safeParse(raw.home).data ?? null,
    documents: portalDocumentsResponseSchema.safeParse(raw.documents).data ?? null,
    applications: portalApplicationsResponseSchema.safeParse(raw.applications).data?.applications ?? [],
    visaFiles: portalVisaResponseSchema.safeParse(raw.visa).data?.visaFiles ?? [],
    profile: portalProfileResponseSchema.safeParse(raw.profile).data ?? null,
  };
}
