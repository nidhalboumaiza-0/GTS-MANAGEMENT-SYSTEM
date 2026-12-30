"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { routing, type AppLocale } from "@/i18n/routing";
import { getAiMonthlyBudgetStatus } from "@/lib/ai";
import { requireAdmin } from "@/lib/auth";

const resumeSchema = z.object({
  newBudgetUsd: z.coerce.number().positive().max(10000),
  locale: z.enum(routing.locales),
});

export async function raiseAiBudgetAndResumeAction(input: {
  newBudgetUsd: number;
  locale: AppLocale;
}): Promise<{ ok?: boolean; errorKey?: "invalidInput" | "budgetMustExceedSpend" | "actionFailed" }> {
  const parsed = resumeSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const { newBudgetUsd, locale } = parsed.data;
  const session = await requireAdmin({ locale, mode: "action" });
  const current = await getAiMonthlyBudgetStatus(session.supabase);
  if (newBudgetUsd <= current.spentUsd) {
    return { errorKey: "budgetMustExceedSpend" };
  }

  const now = new Date().toISOString();
  const { error } = await session.supabase
    .from("app_settings")
    .upsert({ agency_id: session.profile.agency_id, key: "ai_monthly_budget_usd", value: newBudgetUsd, updated_at: now }, { onConflict: "agency_id,key" });

  if (error) return { errorKey: "actionFailed" };

  await session.supabase.rpc("log_activity", {
    p_action: "ai_budget_resumed",
    p_entity: "app_settings",
    p_details: {
      previous_budget_usd: current.budgetUsd,
      new_budget_usd: newBudgetUsd,
      spent_usd: current.spentUsd,
    },
  });

  for (const loc of routing.locales) {
    revalidatePath(`/${loc}/config/ai-usage`);
    revalidatePath(`/${loc}/config/settings`);
    revalidatePath(`/${loc}/dashboard`);
  }
  return { ok: true };
}
