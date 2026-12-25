"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireAdmin } from "@/lib/auth";
import type { Json } from "@/lib/supabase/database.types";
import type { CatalogSuggestionEntityType } from "./catalog-types";
import { applyCatalogSuggestionChange } from "./suggestions-apply";

const suggestionDecisionSchema = z.object({
  suggestionId: z.string().uuid(),
  locale: z.enum(routing.locales),
});

function revalidateCatalogPaths(universityId?: string) {
  for (const loc of routing.locales) {
    revalidatePath(`/${loc}/catalog/updates`);
    revalidatePath(`/${loc}/universities`, "layout");
    revalidatePath(`/${loc}/activity`);
    revalidatePath(`/${loc}`, "layout");
    if (universityId) revalidatePath(`/${loc}/universities/${universityId}`);
  }
}

async function claimPendingSuggestion(
  session: Awaited<ReturnType<typeof requireAdmin>>,
  suggestionId: string,
) {
  const { data: pre } = await session.supabase
    .from("catalog_suggestions")
    .select("status")
    .eq("id", suggestionId)
    .maybeSingle();
  if (!pre) return { errorKey: "notFound" as const };

  const { data: claimed } = await session.supabase
    .from("catalog_suggestions")
    .update({ status: "accepted", decided_by: session.user.id, decided_at: new Date().toISOString() })
    .eq("id", suggestionId)
    .in("status", ["pending", "conflict"])
    .select("id, entity_type, entity_id, field, old_value, new_value, source_email_ids")
    .maybeSingle();

  if (!claimed) return { errorKey: "alreadyHandled" as const };
  return { claimed, prevStatus: pre.status };
}

export async function acceptCatalogSuggestionAction(input: {
  suggestionId: string;
  locale: AppLocale;
}): Promise<{ ok?: boolean; errorKey?: "invalidInput" | "alreadyHandled" | "notFound" | "actionFailed" }> {
  const parsed = suggestionDecisionSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireAdmin({ mode: "action", locale: parsed.data.locale });
  const claim = await claimPendingSuggestion(session, parsed.data.suggestionId);
  if ("errorKey" in claim) return { errorKey: claim.errorKey };

  const applied = await applyCatalogSuggestionChange({
    supabase: session.supabase,
    entityType: claim.claimed.entity_type as CatalogSuggestionEntityType,
    entityId: claim.claimed.entity_id,
    field: claim.claimed.field,
    newValue: claim.claimed.new_value,
    sourceEmailId: claim.claimed.source_email_ids?.[0] ?? null,
  });

  if (!applied.ok) {
    await session.supabase.from("catalog_suggestions").update({ status: claim.prevStatus, decided_by: null, decided_at: null }).eq("id", parsed.data.suggestionId);
    return { errorKey: "actionFailed" };
  }

  await session.supabase.rpc("log_activity", {
    p_action: "catalog_suggestion_accepted",
    p_entity: "catalog_suggestions",
    p_entity_id: claim.claimed.id,
    p_details: { entity_type: claim.claimed.entity_type, entity_id: claim.claimed.entity_id, field: claim.claimed.field, before: claim.claimed.old_value, after: claim.claimed.new_value } as Json,
  });

  revalidateCatalogPaths(applied.revalidateUniversityId);
  return { ok: true };
}

export async function refuseCatalogSuggestionAction(input: {
  suggestionId: string;
  locale: AppLocale;
}): Promise<{ ok?: boolean; errorKey?: "invalidInput" | "alreadyHandled" | "notFound" | "actionFailed" }> {
  const parsed = suggestionDecisionSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireAdmin({ mode: "action", locale: parsed.data.locale });
  const { data: existing } = await session.supabase
    .from("catalog_suggestions")
    .select("id")
    .eq("id", parsed.data.suggestionId)
    .maybeSingle();
  if (!existing) return { errorKey: "notFound" };

  const { data: refused } = await session.supabase
    .from("catalog_suggestions")
    .update({ status: "refused", decided_by: session.user.id, decided_at: new Date().toISOString() })
    .eq("id", parsed.data.suggestionId)
    .in("status", ["pending", "conflict"])
    .select("id, entity_type, entity_id, field")
    .maybeSingle();

  if (!refused) return { errorKey: "alreadyHandled" };

  await session.supabase.rpc("log_activity", {
    p_action: "catalog_suggestion_refused",
    p_entity: "catalog_suggestions",
    p_entity_id: refused.id,
    p_details: {
      entity_type: refused.entity_type,
      entity_id: refused.entity_id,
      field: refused.field,
    } as Json,
  });

  revalidateCatalogPaths();
  return { ok: true };
}
