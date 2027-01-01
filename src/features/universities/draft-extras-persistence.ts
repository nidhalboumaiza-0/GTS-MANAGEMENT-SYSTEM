import "server-only";
import type { StaffSession } from "@/lib/auth";
import { FORMATION_PRO_LEVEL_CODE } from "./catalog-kinds";
import { normalizeUniversitySearchText, parseRequiredDocumentsJson, type universityFormSchema } from "./schemas";

type RequiredDocBucket = "licence" | "master" | "doctorate";

function levelCodeToDocBucket(code: string): RequiredDocBucket | null {
  const c = normalizeUniversitySearchText(code);
  if (c === "licence" || c === "bachelor" || c === "undergraduate") return "licence";
  if (c === "master" || c === "masters" || c === "graduate") return "master";
  if (c === "doctorat" || c === "doctorate" || c === "phd") return "doctorate";
  return null;
}

const LEVEL_SYNONYM_BUCKET: Record<string, RequiredDocBucket> = {
  bachelor: "licence", undergraduate: "licence", l1: "licence", l2: "licence", l3: "licence",
  masters: "master", msc: "master", ma: "master", m1: "master", m2: "master",
  phd: "doctorate", doctorate: "doctorate", doctoral: "doctorate",
};

function matchLevelIdFromText(
  rawLevel: string | null | undefined,
  levels: Array<{ id: string; code: string; name_fr: string; name_en: string; name_ar: string }>,
): string | null {
  const needle = normalizeUniversitySearchText(rawLevel ?? "");
  if (!needle) return null;
  const hit = levels.find((l) =>
    [l.code, l.name_fr, l.name_en, l.name_ar].some((label) => normalizeUniversitySearchText(label) === needle),
  );
  if (hit) return hit.id;
  const synBucket = LEVEL_SYNONYM_BUCKET[needle];
  return synBucket ? (levels.find((l) => levelCodeToDocBucket(l.code) === synBucket)?.id ?? null) : null;
}

function programDedupeKey(name: string, levelId: string | null): string {
  return `${normalizeUniversitySearchText(name)}::${levelId ?? ""}`;
}

export interface DraftExtrasResult {
  warnings: Array<"documentsSaveFailed" | "programsSaveFailed" | "documentsNeedLevel">;
  savedDocumentsCount: number;
  savedProgramsCount: number;
  skippedDuplicateProgramsCount: number;
}

async function saveRequiredDocsForLevels(
  supabase: StaffSession["supabase"],
  universityId: string,
  docs: string[],
  buckets: RequiredDocBucket[],
): Promise<{ saved: number; warning?: "documentsSaveFailed" | "documentsNeedLevel" }> {
  if (docs.length === 0) return { saved: 0 };
  if (buckets.length === 0) return { saved: 0, warning: "documentsNeedLevel" };

  const { data: existing, error: readErr } = await supabase
    .from("universities")
    .select("required_documents")
    .eq("id", universityId)
    .maybeSingle();
  if (readErr) return { saved: 0, warning: "documentsSaveFailed" };

  const current = parseRequiredDocumentsJson(existing?.required_documents);
  const next = { ...current };
  for (const bucket of buckets) {
    next[bucket] = Array.from(new Set([...next[bucket], ...docs]));
  }
  const { error: updateErr } = await supabase
    .from("universities")
    .update({ required_documents: next })
    .eq("id", universityId);
  if (updateErr) return { saved: 0, warning: "documentsSaveFailed" };
  return { saved: docs.length };
}

async function saveDraftProgramsDeduped(
  supabase: StaffSession["supabase"],
  universityId: string,
  programs: Array<{ name: string; level?: string | null }>,
  levels: Array<{ id: string; code: string; name_fr: string; name_en: string; name_ar: string }>,
): Promise<{ saved: number; skipped: number; warning?: "programsSaveFailed" }> {
  if (programs.length === 0) return { saved: 0, skipped: 0 };
  const { data: existingRows, error: readErr } = await supabase
    .from("university_programs")
    .select("name, level_id")
    .eq("university_id", universityId);
  if (readErr) return { saved: 0, skipped: 0, warning: "programsSaveFailed" };

  const seen = new Set((existingRows ?? []).map((r) => programDedupeKey(r.name, r.level_id)));
  const toInsert: Array<{ university_id: string; name: string; level_id: string | null }> = [];
  let skipped = 0;

  for (const pr of programs) {
    const cleanName = pr.name.trim();
    if (cleanName.length < 2) continue;
    const levelId = matchLevelIdFromText(pr.level, levels);
    const key = programDedupeKey(cleanName, levelId);
    if (seen.has(key)) {
      skipped += 1;
      continue;
    }
    seen.add(key);
    toInsert.push({ university_id: universityId, name: cleanName, level_id: levelId });
  }

  if (toInsert.length === 0) return { saved: 0, skipped };
  const { error: insertErr } = await supabase.from("university_programs").insert(toInsert);
  if (insertErr) return { saved: 0, skipped, warning: "programsSaveFailed" };
  return { saved: toInsert.length, skipped };
}

export async function persistDraftExtras(
  supabase: StaffSession["supabase"],
  universityId: string,
  data: ReturnType<typeof universityFormSchema.parse>,
): Promise<DraftExtrasResult> {
  const docs = (data.requiredDocumentsList ?? []).map((d) => d.trim()).filter(Boolean);
  const programs = data.draftPrograms ?? [];
  if (docs.length === 0 && programs.length === 0) {
    return { warnings: [], savedDocumentsCount: 0, savedProgramsCount: 0, skippedDuplicateProgramsCount: 0 };
  }

  const { data: levelRows } = await supabase
    .from("levels")
    .select("id, code, name_fr, name_en, name_ar")
    .eq("is_active", true)
    .neq("code", FORMATION_PRO_LEVEL_CODE);
  const levels = levelRows ?? [];

  const targetBuckets = Array.from(
    new Set(
      data.levelIds
        .map((id) => levels.find((l) => l.id === id)?.code)
        .map((code) => (code ? levelCodeToDocBucket(code) : null))
        .filter((b): b is RequiredDocBucket => b !== null),
    ),
  );

  const [docRes, progRes] = await Promise.all([
    saveRequiredDocsForLevels(supabase, universityId, docs, targetBuckets),
    saveDraftProgramsDeduped(supabase, universityId, programs, levels),
  ]);

  const warnings: DraftExtrasResult["warnings"] = [];
  if (docRes.warning) warnings.push(docRes.warning);
  if (progRes.warning) warnings.push(progRes.warning);
  return {
    warnings,
    savedDocumentsCount: docRes.saved,
    savedProgramsCount: progRes.saved,
    skippedDuplicateProgramsCount: progRes.skipped,
  };
}
