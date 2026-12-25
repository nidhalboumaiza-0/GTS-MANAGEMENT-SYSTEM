"use server";

import { z } from "zod";
import { requireUser } from "@/lib/auth";
import type { Database } from "@/lib/supabase/database.types";
import { getVerifiedPresetByHash } from "./presets/cerfa-14571-06";
import type { MappingStatus, PdfFormFieldBox } from "./types";

const applyPresetSchema = z.object({ templateId: z.string().uuid(), locale: z.enum(["fr", "en", "ar"]) });

/** A7: Replaces a human-edited mapping on a known official form with its verified preset (owner or admin only). */
export async function applyVerifiedPresetAction(raw: unknown): Promise<{
  errorKey?: string; mapping?: PdfFormFieldBox[]; mappingStatus?: MappingStatus;
}> {
  const parsed = applyPresetSchema.safeParse(raw);
  if (!parsed.success) return { errorKey: "invalidInput" };
  const session = await requireUser({ locale: parsed.data.locale, mode: "action" });
  const { data: tpl } = await session.supabase.from("pdf_form_templates").select("id, file_hash").eq("id", parsed.data.templateId).maybeSingle();
  if (!tpl) return { errorKey: "notFound" };
  const preset = getVerifiedPresetByHash(tpl.file_hash);
  if (!preset) return { errorKey: "notFound" };
  const { data: updated, error } = await session.supabase
    .from("pdf_form_templates")
    .update({
      mapping: preset.mapping as unknown as Database["public"]["Tables"]["pdf_form_templates"]["Update"]["mapping"],
      mapping_status: "ready", mapping_error: null, mapping_edited_by_human: false, ai_model: "verified-preset",
    })
    .eq("id", tpl.id).select("id").maybeSingle();
  if (error) return { errorKey: "saveFailed" };
  if (!updated) return { errorKey: "forbidden" };
  return { mapping: preset.mapping, mappingStatus: "ready" };
}
