import "server-only";
import { z } from "zod";
import type { AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth";
import { getStudentCredentialSummaryWithClient } from "./service";
import type { StudentCredentialSummary } from "./types";

const uuidSchema = z.string().uuid();

export async function getStudentCredentialSummary(
  locale: AppLocale,
  studentId: string,
): Promise<StudentCredentialSummary> {
  const session = await requireUser({ locale });
  if (!uuidSchema.safeParse(studentId).success) {
    return { hasCredentials: false, email: null, updatedAt: null, updatedByName: null };
  }
  return getStudentCredentialSummaryWithClient(
    session.supabase,
    { id: session.user.id, isActive: session.profile.is_active },
    studentId,
  );
}
