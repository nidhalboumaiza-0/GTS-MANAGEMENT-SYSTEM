import {
  formatMinorUnitsToInput,
  getDefaultCurrencyForCountry,
  parseAmountToMinorUnits,
} from "../currency";
import {
  filterCascadeUniversities,
  resolveDefaultPlatformId,
  resolvePrefilledFee,
} from "../cascade";
import type {
  CascadeProgramOption,
  CascadeUniversityOption,
  StudentApplicationsBundle,
  SupportedCurrency,
} from "../types";

export function groupByCountry(list: CascadeUniversityOption[]): Map<string, CascadeUniversityOption[]> {
  const map = new Map<string, CascadeUniversityOption[]>();
  for (const u of list) {
    const arr = map.get(u.countryId) ?? [];
    arr.push(u);
    map.set(u.countryId, arr);
  }
  return map;
}

function buildPreselectedState(
  preUniv: CascadeUniversityOption,
  opts: { studentLevelId: string; studentDesiredFieldId: string | null; bundle: StudentApplicationsBundle },
  countryCodeMap: Map<string, string>,
  levelCodeMap: Map<string, string>,
) {
  const isCentre = preUniv.kind === "training_center";
  const targetType: "university" | "training_center" = isCentre ? "training_center" : "university";
  const cCode = countryCodeMap.get(preUniv.countryId) ?? "";
  const lvCode = levelCodeMap.get(opts.studentLevelId) ?? "";
  const hasLv = !isCentre && (preUniv.levelIds.includes(opts.studentLevelId) || (lvCode === "doctorat" && preUniv.offersDoctorate));
  const hasFld = Boolean(opts.studentDesiredFieldId && preUniv.studyFieldIds.includes(opts.studentDesiredFieldId));
  const fee = computeFeeFields(preUniv, undefined, cCode);

  return {
    targetType,
    countryId: preUniv.countryId,
    levelId: hasLv ? opts.studentLevelId : "",
    studyFieldId: hasFld && opts.studentDesiredFieldId ? opts.studentDesiredFieldId : "",
    universityId: preUniv.id,
    platformId: resolveDefaultPlatformId(opts.bundle.platforms, cCode, targetType),
    ...fee,
  };
}

export function buildInitialAppState(opts: {
  studentCountryId: string;
  studentLevelId: string;
  studentStudyPath?: "university" | "training_center" | "both";
  studentDesiredFieldId: string | null;
  bundle: StudentApplicationsBundle;
  preselectedUniversityId?: string | null;
}) {
  const countryCodeMap = new Map(opts.bundle.countries.map((c) => [c.id, c.code]));
  const levelCodeMap = new Map(opts.bundle.levels.map((l) => [l.id, l.code]));
  const allPool = [...opts.bundle.initialUniversities, ...(opts.bundle.initialTrainingCentres ?? [])];
  const preUniv = opts.preselectedUniversityId
    ? allPool.find((u) => u.id === opts.preselectedUniversityId)
    : undefined;
  if (preUniv) return buildPreselectedState(preUniv, opts, countryCodeMap, levelCodeMap);

  const defaultType: "university" | "training_center" = opts.studentStudyPath === "training_center" ? "training_center" : "university";
  const cCode = countryCodeMap.get(opts.studentCountryId) ?? "";
  return {
    targetType: defaultType,
    countryId: opts.studentCountryId,
    levelId: defaultType === "training_center" ? "" : opts.studentLevelId,
    studyFieldId: opts.studentDesiredFieldId ?? "",
    universityId: "",
    platformId: resolveDefaultPlatformId(opts.bundle.platforms, cCode, defaultType),
    isFree: true,
    amountText: "",
    currency: getDefaultCurrencyForCountry(cCode),
  };
}

export function computeFeeFields(
  univ: CascadeUniversityOption | undefined,
  prog: CascadeProgramOption | undefined,
  cCode: string,
) {
  const fee = resolvePrefilledFee(univ, prog);
  const currency = (fee.currency as SupportedCurrency | null) ?? getDefaultCurrencyForCountry(cCode);
  return {
    isFree: fee.isFree,
    currency,
    amountText: !fee.isFree && fee.amount !== null ? formatMinorUnitsToInput(fee.amount, currency) : "",
  };
}

export function hasUniversityInFiltered(
  universities: readonly CascadeUniversityOption[],
  criteria: { countryId: string; levelId: string; levelCode: string; studyFieldId: string; targetType?: "university" | "training_center" },
  universityId: string,
) {
  return universityId
    ? filterCascadeUniversities(universities, criteria).some((u) => u.id === universityId)
    : false;
}

export function parseSubmittedFee(isFree: boolean, amountText: string, currency: SupportedCurrency) {
  if (isFree) return { ok: true as const, amount: null };
  const amount = parseAmountToMinorUnits(amountText, currency);
  return amount === null ? { ok: false as const } : { ok: true as const, amount };
}
