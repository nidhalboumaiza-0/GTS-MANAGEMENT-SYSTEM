import "server-only";
import { z } from "zod";
import { isIdentityAiEnabled } from "@/lib/ai";
import type { AssistantToolContext } from "./student-tools";

export const getStudentIdentityInput = z.object({
  studentId: z.string().uuid(),
});

/**
 * Read-only student identity tool (caller's RLS).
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
  const { data, error } = await ctx.supabase
    .from("student_identity")
    .select("student_id, birth_date, birth_place, birth_country, nationality, sex, marital_status, father_name, mother_name, national_id_number, passport_issue_date, passport_issuing_authority, ai_consent_on")
    .eq("student_id", input.studentId)
    .maybeSingle();
  if (error) return { error: `get_student_identity failed: ${error.message}` };
  if (!data) return { found: false };
  if (!data.ai_consent_on) return { error: "consent_required" };
  return { found: true, identity: data };
}
