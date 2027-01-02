import type {
  ApplicationListItem,
  CascadeProgramOption,
  CascadeUniversityOption,
  CatalogPlatformOption,
  StudentApplicationDocOption,
} from "./types";

function matchesTargetKind(kind: CascadeUniversityOption["kind"], target: "university" | "training_center"): boolean {
  if (kind === "platform") return false;
  return target === "training_center" ? kind === "training_center" : kind !== "training_center";
}

function matchesLevelCriterion(u: CascadeUniversityOption, criteria: { levelId: string; levelCode: string }, target: "university" | "training_center"): boolean {
  if (target === "training_center" || !criteria.levelId) return true;
  return u.levelIds.includes(criteria.levelId) || (criteria.levelCode === "doctorat" && u.offersDoctorate);
}

export function filterCascadeUniversities(
  universities: readonly CascadeUniversityOption[],
  criteria: {
    countryId: string;
    levelId: string;
    levelCode: string;
    studyFieldId: string;
    targetType?: "university" | "training_center";
  },
): CascadeUniversityOption[] {
  const target = criteria.targetType ?? "university";
  return universities.filter((u) => {
    if (!matchesTargetKind(u.kind, target)) return false;
    if (criteria.countryId && u.countryId !== criteria.countryId) return false;
    if (!matchesLevelCriterion(u, criteria, target)) return false;
    if (criteria.studyFieldId && !u.studyFieldIds.includes(criteria.studyFieldId)) return false;
    return true;
  });
}

function findPlatformBySourceOrCountry(platforms: readonly CatalogPlatformOption[], sourceKey: string, countryCode: string): string {
  return (
    platforms.find((p) => p.sourceKey === sourceKey)?.id ??
    platforms.find((p) => p.countryCode.toLowerCase() === countryCode)?.id ??
    ""
  );
}

export function resolveDefaultPlatformId(
  platforms: readonly CatalogPlatformOption[],
  countryCode: string,
  targetType: "university" | "training_center" = "university",
): string {
  if (targetType === "training_center") return "";
  const code = countryCode.trim().toLowerCase();
  if (code === "fr") return findPlatformBySourceOrCountry(platforms, "platform::fr::campus-france", "fr");
  if (code === "it") return findPlatformBySourceOrCountry(platforms, "platform::it::universitaly", "it");
  return "";
}

export function resolveUniversityPreview(
  university: CascadeUniversityOption | undefined,
  levelCode: string,
): {
  howToApply: string | null;
  languageRequirement: string | null;
  requiredDocuments: string[];
} | null {
  if (!university || university.kind === "training_center") return null;
  const code = levelCode.trim().toLowerCase();
  if (code === "doctorat") {
    return {
      howToApply: university.doctorateHowToApply || university.howToApply,
      languageRequirement:
        university.doctorateLanguageRequirement || university.languageRequirement,
      requiredDocuments: university.requiredDocuments.doctorate,
    };
  }
  return {
    howToApply: university.howToApply,
    languageRequirement: university.languageRequirement,
    requiredDocuments:
      code === "master"
        ? university.requiredDocuments.master
        : university.requiredDocuments.licence,
  };
}

export function resolvePrefilledFee(
  university: CascadeUniversityOption | undefined,
  program: CascadeProgramOption | undefined,
): {
  isFree: boolean;
  amount: number | null;
  currency: string | null;
} {
  // Never prefill application fee from training centre tuition_text.
  if (university?.kind === "training_center") {
    return { isFree: true, amount: null, currency: null };
  }
  if (program && (!program.isFree || program.feeAmount !== null)) {
    return {
      isFree: program.isFree,
      amount: program.feeAmount,
      currency: program.feeCurrency,
    };
  }
  if (university) {
    return {
      isFree: university.isFree,
      amount: university.defaultFeeAmount,
      currency: university.feeCurrency,
    };
  }
  return { isFree: true, amount: null, currency: null };
}

export function resolveAutoTickedDocumentIds(
  docOptions: readonly StudentApplicationDocOption[],
): string[] {
  return docOptions
    .filter((d) => d.alreadyHasStudentDoc)
    .map((d) => d.documentTypeId);
}

export function resolvePreviousApplicationDocumentIds(
  applications: readonly ApplicationListItem[],
): string[] {
  if (applications.length === 0) return [];
  const sorted = [...applications].sort((a, b) =>
    b.appliedOn !== a.appliedOn
      ? b.appliedOn.localeCompare(a.appliedOn)
      : b.id.localeCompare(a.id),
  );
  return sorted[0].documents.map((d) => d.documentTypeId);
}
