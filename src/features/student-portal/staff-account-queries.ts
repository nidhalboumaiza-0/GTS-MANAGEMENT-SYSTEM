import "server-only";
import type { AppLocale } from "@/i18n/routing";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export interface StudentPortalAccountSummary {
  exists: boolean;
  isActive: boolean;
  mustChangePassword: boolean;
  lastSignInAt: string | null;
  email: string | null;
}

export async function getStudentPortalAccountSummary(
  locale: AppLocale,
  studentId: string,
): Promise<StudentPortalAccountSummary> {
  const session = await requireUser({ locale });
  const { data: acc } = await session.supabase
    .from("student_accounts")
    .select("user_id, is_active, must_change_password, last_sign_in_at")
    .eq("student_id", studentId)
    .maybeSingle();

  if (!acc) {
    return { exists: false, isActive: false, mustChangePassword: false, lastSignInAt: null, email: null };
  }

  let email: string | null = null;
  try {
    const userRes = await createAdminClient().auth.admin.getUserById(acc.user_id);
    email = userRes.data.user?.email ?? null;
  } catch {
    email = null;
  }

  return {
    exists: true,
    isActive: acc.is_active,
    mustChangePassword: acc.must_change_password,
    lastSignInAt: acc.last_sign_in_at,
    email,
  };
}
