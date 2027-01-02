import "server-only";
import { FORMATION_PRO_LEVEL_CODE } from "@/features/universities";
import type { StaffSession } from "@/lib/auth";
import type { StudentStudyPath } from "./types";

export function parseStudyPath(raw: string | null | undefined): StudentStudyPath {
  return raw === "training_center" || raw === "both" ? raw : "university";
}

export async function checkFormationProNeedsConfirm(
  supabase: StaffSession["supabase"],
  countryId: string,
  studyPath: StudentStudyPath,
  levels: Array<{ id: string; code: string }>,
): Promise<boolean> {
  if (studyPath === "university") return false;
  const proLevelId = levels.find((l) => l.code === FORMATION_PRO_LEVEL_CODE)?.id;
  if (!proLevelId) return true;
  const [{ count }, { data: verif }] = await Promise.all([
    supabase.from("requirements").select("id", { count: "exact", head: true }).eq("country_id", countryId).eq("level_id", proLevelId),
    supabase.from("requirement_list_verifications").select("verified_at").eq("list_kind", "country_level").eq("country_id", countryId).eq("level_id", proLevelId).maybeSingle(),
  ]);
  return (count ?? 0) === 0 || !verif?.verified_at;
}
