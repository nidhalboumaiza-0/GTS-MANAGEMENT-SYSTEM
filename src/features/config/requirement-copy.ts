import type {
  ConfigCountry,
  ConfigDocumentType,
  ConfigLevel,
  ConfigRequirement,
  CopyDocChange,
  CopyRequirementsMode,
  CopyTargetPair,
  CopyTargetPreview,
} from "./types";

function buildReqMap(
  requirements: ConfigRequirement[],
  countryId: string,
  levelId: string,
): Map<string, boolean> {
  const map = new Map<string, boolean>();
  for (const r of requirements) {
    if (r.countryId === countryId && r.levelId === levelId) {
      map.set(r.documentTypeId, r.needsTranslation);
    }
  }
  return map;
}

function expandTargetPairs(params: {
  sourceCountryId: string;
  sourceLevelId: string | null;
  targets: CopyTargetPair[];
  levels: ConfigLevel[];
}): Array<{ targetCountryId: string; targetLevelId: string; sourceLevelId: string }> {
  const expanded: Array<{
    targetCountryId: string;
    targetLevelId: string;
    sourceLevelId: string;
  }> = [];
  const seen = new Set<string>();

  for (const t of params.targets) {
    const levelList =
      params.sourceLevelId === null
        ? params.levels
        : params.levels.filter((l) => l.id === t.levelId);

    for (const lvl of levelList) {
      const resolvedSrcLevel = params.sourceLevelId ?? lvl.id;
      if (
        t.countryId === params.sourceCountryId &&
        lvl.id === resolvedSrcLevel
      ) {
        continue;
      }
      const key = `${t.countryId}:${lvl.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      expanded.push({
        targetCountryId: t.countryId,
        targetLevelId: lvl.id,
        sourceLevelId: resolvedSrcLevel,
      });
    }
  }

  return expanded;
}

function diffSinglePair(params: {
  srcMap: Map<string, boolean>;
  targetMap: Map<string, boolean>;
  mode: CopyRequirementsMode;
  docById: Map<string, ConfigDocumentType>;
}): Pick<CopyTargetPreview, "added" | "removed" | "translationChanges"> {
  const added: CopyDocChange[] = [];
  const removed: CopyDocChange[] = [];
  const translationChanges: CopyDocChange[] = [];

  for (const [docId, srcNeedsTrans] of params.srcMap) {
    const doc = params.docById.get(docId);
    if (!doc) continue;
    if (!params.targetMap.has(docId)) {
      added.push({ documentType: doc, needsTranslation: srcNeedsTrans });
    } else if (params.mode === "replace") {
      const prev = params.targetMap.get(docId) ?? false;
      if (prev !== srcNeedsTrans) {
        translationChanges.push({
          documentType: doc,
          needsTranslation: srcNeedsTrans,
          previousNeedsTranslation: prev,
        });
      }
    }
  }

  if (params.mode === "replace") {
    for (const [docId, targetNeedsTrans] of params.targetMap) {
      if (params.srcMap.has(docId)) continue;
      const doc = params.docById.get(docId);
      if (doc) {
        removed.push({ documentType: doc, needsTranslation: targetNeedsTrans });
      }
    }
  }

  return { added, removed, translationChanges };
}

export function computeCopyPreview(params: {
  sourceCountryId: string;
  sourceLevelId: string | null;
  mode: CopyRequirementsMode;
  targets: CopyTargetPair[];
  countries: ConfigCountry[];
  levels: ConfigLevel[];
  documentTypes: ConfigDocumentType[];
  requirements: ConfigRequirement[];
  openCountsByPair: Record<string, number>;
}): CopyTargetPreview[] {
  const countryById = new Map(params.countries.map((c) => [c.id, c]));
  const levelById = new Map(params.levels.map((l) => [l.id, l]));
  const docById = new Map(params.documentTypes.map((d) => [d.id, d]));

  const expanded = expandTargetPairs(params);
  const previews: CopyTargetPreview[] = [];

  for (const pair of expanded) {
    const country = countryById.get(pair.targetCountryId);
    const level = levelById.get(pair.targetLevelId);
    if (!country || !level) continue;

    const srcMap = buildReqMap(
      params.requirements,
      params.sourceCountryId,
      pair.sourceLevelId,
    );
    const targetMap = buildReqMap(
      params.requirements,
      pair.targetCountryId,
      pair.targetLevelId,
    );
    const diff = diffSinglePair({ srcMap, targetMap, mode: params.mode, docById });
    const openStudentsCount =
      params.openCountsByPair[`${pair.targetCountryId}:${pair.targetLevelId}`] ?? 0;

    previews.push({
      country,
      level,
      ...diff,
      openStudentsCount,
      hasChanges:
        diff.added.length > 0 ||
        diff.removed.length > 0 ||
        diff.translationChanges.length > 0,
    });
  }

  return previews;
}
