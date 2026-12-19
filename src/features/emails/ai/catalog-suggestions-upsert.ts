import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/supabase/database.types";

export type CatalogSuggestionEntityType = "university" | "program" | "scholarship" | "visa_rule";

export interface CatalogSuggestionInput {
  entityType: CatalogSuggestionEntityType;
  entityId: string;
  field: string;
  oldValue: Json | null;
  newValue: Json;
  isConflict: boolean;
  emailId: string;
}

function stableStringify(val: unknown): string {
  if (val === null || val === undefined) return "null";
  if (typeof val !== "object") return JSON.stringify(val);
  if (Array.isArray(val)) return `[${val.map(stableStringify).join(",")}]`;
  const entries = Object.entries(val as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
}

export async function upsertCatalogSuggestion(
  admin: SupabaseClient<Database>,
  input: CatalogSuggestionInput,
): Promise<"inserted" | "incremented" | "skipped_refused"> {
  const { data: existingRows } = await admin
    .from("catalog_suggestions")
    .select("id, status, times_seen, source_email_ids, new_value")
    .eq("entity_type", input.entityType)
    .eq("entity_id", input.entityId)
    .eq("field", input.field);

  const targetSig = stableStringify(input.newValue);
  const match = (existingRows ?? []).find((r) => stableStringify(r.new_value) === targetSig);

  if (match) {
    if (match.status === "refused" || match.status === "accepted") return "skipped_refused";
    const nextSources = match.source_email_ids.includes(input.emailId)
      ? match.source_email_ids
      : [...match.source_email_ids, input.emailId];
    await admin
      .from("catalog_suggestions")
      .update({
        times_seen: match.times_seen + 1,
        source_email_ids: nextSources,
        status: input.isConflict ? "conflict" : match.status,
      })
      .eq("id", match.id);
    return "incremented";
  }

  const { error } = await admin.from("catalog_suggestions").insert({
    entity_type: input.entityType,
    entity_id: input.entityId,
    field: input.field,
    old_value: input.oldValue,
    new_value: input.newValue as NonNullable<Json>,
    status: input.isConflict ? "conflict" : "pending",
    times_seen: 1,
    source_email_ids: [input.emailId],
  });
  if (error) throw new Error(`Failed saving catalog suggestion: ${error.message}`);
  return "inserted";
}
