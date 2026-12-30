"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { routing } from "@/i18n/routing";
import { requireAdmin } from "@/lib/auth";

const saveUniLevelDocsSchema = z.object({
  universityId: z.string().uuid(),
  levelId: z.string().uuid().nullable(),
  items: z.array(
    z.object({
      documentTypeId: z.string().uuid(),
      needsTranslation: z.boolean(),
      note: z.string().trim().max(500).nullable().optional(),
      sortOrder: z.number().int().min(0).max(9999),
    }),
  ),
  markVerified: z.boolean().default(false),
  locale: z.enum(["fr", "en", "ar"]),
});

export async function saveUniversityLevelDocsAction(
  input: z.infer<typeof saveUniLevelDocsSchema>,
): Promise<{ ok?: boolean; errorKey?: string }> {
  const parsed = saveUniLevelDocsSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireAdmin({ locale: parsed.data.locale, mode: "action" });
  const { error } = await session.supabase.rpc("save_university_level_documents", {
    p_university_id: parsed.data.universityId,
    p_level_id: parsed.data.levelId as unknown as string,
    p_items: parsed.data.items.map((i) => ({
      document_type_id: i.documentTypeId,
      needs_translation: i.needsTranslation,
      note: i.note ?? null,
      sort_order: i.sortOrder,
    })),
    p_mark_verified: parsed.data.markVerified,
  });
  if (error) return { errorKey: "actionFailed" };

  for (const loc of routing.locales) {
    revalidatePath(`/${loc}/universities/${parsed.data.universityId}`);
  }
  return { ok: true };
}
