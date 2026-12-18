import type {
  ApplicationListItem,
  CascadeProgramOption,
  CascadeUniversityOption,
  CatalogPlatformOption,
  StudentApplicationDocOption,
} from "./types";

export function filterCascadeUniversities(
  universities: readonly CascadeUniversityOption[],
  criteria: {
    countryId: string;
    levelId: string;
    levelCode: string;
    studyFieldId: string;
  },
): CascadeUniversityOption[] {
  return universities.filter((u) => {
    if (u.kind === "platform") return false;
    if (criteria.countryId && u.countryId !== criteria.countryId) return false;
    if (criteria.levelId) {
      const matchesLevel =
        u.levelIds.includes(criteria.levelId) ||
        (criteria.levelCode === "doctorat" && u.offersDoctorate);
      if (!matchesLevel) return false;
    }
    if (criteria.studyFieldId && !u.studyFieldIds.includes(criteria.studyFieldId)) {
      return false;
    }
    return true;
  });
}

export function resolveDefaultPlatformId(
  platforms: readonly CatalogPlatformOption[],
  countryCode: string,
): string {
  const code = countryCode.trim().toLowerCase();
  if (code === "fr") {
    return (
      platforms.find((p) => p.sourceKey === "platform::fr::campus-france")?.id ??
      platforms.find((p) => p.countryCode.toLowerCase() === "fr")?.id ??
      ""
    );
  }
  if (code === "it") {
    return (
      platforms.find((p) => p.sourceKey === "platform::it::universitaly")?.id ??
      platforms.find((p) => p.countryCode.toLowerCase() === "it")?.id ??
      ""
    );
  }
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
  if (!university) return null;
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
