import "server-only";
import { z } from "zod";
import { isIdentityAiEnabled } from "@/lib/ai";
import type { AssistantToolContext } from "./student-tools";

export const getStudentIdentityInput = z.object({
  studentId: z.string().uuid(),
});

/**
 * Read-only student identity tool (caller's RLS), including passport_number & passport_expiry (A12).
 * Blocked unless AI_ALLOW_IDENTITY_DOCUMENTS=true and ANTHROPIC_BASE_URL is the official host (Rule 22, 2026-12-24).
 */
export async function getStudentIdentityTool(
  ctx: AssistantToolContext,
  input: z.infer<typeof getStudentIdentityInput>,
  env?: Record<string, string | undefined>,
) {
  if (!isIdentityAiEnabled(env)) {
    return { error: "identity_ai_disabled" };
  }
  const [idRes, stuRes] = await Promise.all([
    ctx.supabase
      .from("student_identity")
      .select("student_id, birth_date, birth_place, birth_country, nationality, sex, marital_status, father_name, mother_name, national_id_number, passport_issue_date, passport_issuing_authority, ai_consent_on")
      .eq("student_id", input.studentId)
      .maybeSingle(),
    ctx.supabase
      .from("students")
      .select("passport_number, passport_expiry")
      .eq("id", input.studentId)
      .maybeSingle(),
  ]);
  if (idRes.error) return { error: `get_student_identity failed: ${idRes.error.message}` };
  if (stuRes.error) return { error: `get_student_identity failed: ${stuRes.error.message}` };
  if (!idRes.data) return { found: false };
  if (!idRes.data.ai_consent_on) return { error: "consent_required" };
  return {
    found: true,
    identity: {
      ...idRes.data,
      passport_number: stuRes.data?.passport_number ?? null,
      passport_expiry: stuRes.data?.passport_expiry ?? null,
    },
  };
}
