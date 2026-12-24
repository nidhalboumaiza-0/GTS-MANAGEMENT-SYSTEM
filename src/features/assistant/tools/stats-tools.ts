import "server-only";
import { z } from "zod";
import { callUntypedRpc } from "@/lib/supabase/rpc";
import type { AssistantToolContext } from "./student-tools";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function unwrapStatsResult(toolName: string, data: Record<string, unknown> | null, error: { message: string } | null) {
  if (error) return { error: `${toolName} failed: ${error.message}` };
  if (!data) return { error: `${toolName} returned no data` };
  if (typeof data.error === "string") return { error: `${toolName} failed: ${data.error}` };
  return data;
}

export const agencyStatsInput = z.object({
  groupBy: z.enum(["university", "country", "field", "level", "month", "employee"]).default("country"),
  countryCode: z.string().trim().max(4).optional(),
  fieldCode: z.string().trim().max(64).optional(),
  levelCode: z.string().trim().max(32).optional(),
  from: z.string().regex(DATE_RE).optional(),
  to: z.string().regex(DATE_RE).optional(),
  status: z.enum(["preparing", "submitted", "accepted", "refused", "withdrawn"]).optional(),
});

export async function agencyStatsTool(ctx: AssistantToolContext, input: z.infer<typeof agencyStatsInput>) {
  const { data, error } = await callUntypedRpc<Record<string, unknown>>(ctx.supabase, "assistant_agency_stats", {
    p_group_by: input.groupBy,
    p_country_code: input.countryCode ?? null,
    p_field_code: input.fieldCode ?? null,
    p_level_code: input.levelCode ?? null,
    p_from: input.from ?? null,
    p_to: input.to ?? null,
    p_status: input.status ?? null,
  });
  return unwrapStatsResult("agency_stats", data, error);
}

export const studentHistoryInput = z.object({
  studentId: z.string().uuid(),
});

export async function studentHistoryTool(ctx: AssistantToolContext, input: z.infer<typeof studentHistoryInput>) {
  const { data, error } = await callUntypedRpc<Record<string, unknown>>(ctx.supabase, "assistant_student_history", {
    p_student_id: input.studentId,
  });
  return unwrapStatsResult("student_history", data, error);
}

export const similarCasesInput = z.object({
  studentId: z.string().uuid(),
  limit: z.number().int().min(1).max(50).default(20),
});

export async function similarCasesTool(ctx: AssistantToolContext, input: z.infer<typeof similarCasesInput>) {
  const { data, error } = await callUntypedRpc<Record<string, unknown>>(ctx.supabase, "assistant_similar_cases", {
    p_student_id: input.studentId,
    p_limit: input.limit,
  });
  return unwrapStatsResult("similar_cases", data, error);
}

export const refusalPatternsInput = z.object({
  countryCode: z.string().trim().max(4).optional(),
  universityId: z.string().uuid().optional(),
  from: z.string().regex(DATE_RE).optional(),
  to: z.string().regex(DATE_RE).optional(),
});

export async function refusalPatternsTool(ctx: AssistantToolContext, input: z.infer<typeof refusalPatternsInput>) {
  const { data, error } = await callUntypedRpc<Record<string, unknown>>(ctx.supabase, "assistant_refusal_patterns", {
    p_country_code: input.countryCode ?? null,
    p_university_id: input.universityId ?? null,
    p_from: input.from ?? null,
    p_to: input.to ?? null,
  });
  return unwrapStatsResult("refusal_patterns", data, error);
}
