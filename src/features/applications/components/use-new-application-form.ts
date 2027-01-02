"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { createApplicationAction } from "../actions";
import { getCascadeCatalogAction } from "../catalog-actions";
import {
  filterCascadeUniversities,
  resolveAutoTickedDocumentIds,
  resolveDefaultPlatformId,
  resolvePreviousApplicationDocumentIds,
} from "../cascade";
import type {
  CascadeProgramOption,
  CascadeUniversityOption,
  StudentApplicationsBundle,
  SupportedCurrency,
} from "../types";
import { isTrainingCentreRisky } from "./training-centre-warnings";
import {
  buildInitialAppState,
  computeFeeFields,
  groupByCountry,
  hasUniversityInFiltered,
  parseSubmittedFee,
} from "./new-application-form-helpers";

function useApplicationBaseState(opts: {
  studentCountryId: string; studentLevelId: string; studentStudyPath?: "university" | "training_center" | "both";
  studentDesiredFieldId: string | null; bundle: StudentApplicationsBundle; preselectedUniversityId?: string | null;
}) {
  const init = React.useMemo(() => buildInitialAppState(opts), [opts]);
  const [targetType, setTargetType] = React.useState<"university" | "training_center">(init.targetType);
  const [catalogByCountry, setCatalogByCountry] = React.useState(() => groupByCountry(opts.bundle.initialUniversities));
  const [centresByCountry, setCentresByCountry] = React.useState(() => groupByCountry(opts.bundle.initialTrainingCentres ?? []));
  const [loadingCountry, setLoadingCountry] = React.useState(false);
  const [countryId, setCountryId] = React.useState(init.countryId);
  const [levelId, setLevelId] = React.useState(init.levelId);
  const [studyFieldId, setStudyFieldId] = React.useState(init.studyFieldId);
  const [universityId, setUniversityId] = React.useState(init.universityId);
  const [programId, setProgramId] = React.useState("");
  const [platformId, setPlatformId] = React.useState(init.platformId);
  const [appliedOn, setAppliedOn] = React.useState(opts.bundle.todayTunis);
  const [isFree, setIsFree] = React.useState(init.isFree);
  const [amountText, setAmountText] = React.useState(init.amountText);
  const [currency, setCurrency] = React.useState<SupportedCurrency>(init.currency);
  const [note, setNote] = React.useState("");
  const [acknowledgedVisaRisk, setAcknowledgedVisaRisk] = React.useState(false);
  const [documentTypeIds, setDocumentTypeIds] = React.useState(() => resolveAutoTickedDocumentIds(opts.bundle.documentOptions));
  const [submitting, setSubmitting] = React.useState(false);
  return {
    targetType, setTargetType, catalogByCountry, setCatalogByCountry, centresByCountry, setCentresByCountry,
    loadingCountry, setLoadingCountry, countryId, setCountryId, levelId, setLevelId, studyFieldId, setStudyFieldId,
    universityId, setUniversityId, programId, setProgramId, platformId, setPlatformId,
    appliedOn, setAppliedOn, isFree, setIsFree, amountText, setAmountText,
    currency, setCurrency, note, setNote, acknowledgedVisaRisk, setAcknowledgedVisaRisk,
    documentTypeIds, setDocumentTypeIds, submitting, setSubmitting,
  };
}

type FormBaseState = ReturnType<typeof useApplicationBaseState>;
interface FormDerived {
  countryCodeMap: Map<string, string>;
  levelCodeMap: Map<string, string>;
  countryUniversities: CascadeUniversityOption[];
  selectedLevelCode: string;
  selectedCountryCode: string;
  filteredUniversities: CascadeUniversityOption[];
  selectedUniversity: CascadeUniversityOption | undefined;
}

async function loadCountryCatalogIntoCache(
  locale: AppLocale,
  countryId: string,
  targetType: "university" | "training_center",
  s: FormBaseState,
) {
  const cache = targetType === "training_center" ? s.centresByCountry : s.catalogByCountry;
  if (cache.has(countryId)) return;
  s.setLoadingCountry(true);
  const res = await getCascadeCatalogAction({ countryId, targetType, locale });
  s.setLoadingCountry(false);
  if (!res.ok || !res.universities) return;
  const setter = targetType === "training_center" ? s.setCentresByCountry : s.setCatalogByCountry;
  setter((prev) => new Map(prev).set(countryId, res.universities ?? []));
}

function useCascadeFilterHandlers(
  bundle: StudentApplicationsBundle,
  s: FormBaseState,
  derived: FormDerived,
  setFeeFrom: (u: CascadeUniversityOption | undefined, p: CascadeProgramOption | undefined, cCode: string) => void,
) {
  const locale = useLocale() as AppLocale;
  const resetSelection = (cCode: string, nextType: "university" | "training_center") => {
    s.setUniversityId(""); s.setProgramId(""); s.setAcknowledgedVisaRisk(false);
    s.setPlatformId(resolveDefaultPlatformId(bundle.platforms, cCode, nextType));
    setFeeFrom(undefined, undefined, cCode);
  };
  return {
    handleTargetTypeChange: async (nextType: "university" | "training_center") => {
      if (nextType === s.targetType) return;
      s.setTargetType(nextType); resetSelection(derived.selectedCountryCode, nextType);
      await loadCountryCatalogIntoCache(locale, s.countryId, nextType, s);
    },
    handleCountryChange: async (nextId: string) => {
      s.setCountryId(nextId); resetSelection(derived.countryCodeMap.get(nextId) ?? "", s.targetType);
      await loadCountryCatalogIntoCache(locale, nextId, s.targetType, s);
    },
    handleLevelChange: (nextLv: string) => {
      s.setLevelId(nextLv);
      const criteria = { countryId: s.countryId, levelId: nextLv, levelCode: derived.levelCodeMap.get(nextLv) ?? "", studyFieldId: s.studyFieldId, targetType: s.targetType };
      if (s.universityId && !hasUniversityInFiltered(derived.countryUniversities, criteria, s.universityId)) { s.setUniversityId(""); s.setProgramId(""); }
    },
    handleStudyFieldChange: (nextFld: string) => {
      s.setStudyFieldId(nextFld);
      const criteria = { countryId: s.countryId, levelId: s.levelId, levelCode: derived.selectedLevelCode, studyFieldId: nextFld, targetType: s.targetType };
      if (s.universityId && !hasUniversityInFiltered(derived.countryUniversities, criteria, s.universityId)) { s.setUniversityId(""); s.setProgramId(""); s.setAcknowledgedVisaRisk(false); }
    },
    handleUniversityChange: (nextId: string) => {
      s.setUniversityId(nextId); s.setProgramId(""); s.setAcknowledgedVisaRisk(false);
      setFeeFrom(derived.filteredUniversities.find((u) => u.id === nextId), undefined, derived.selectedCountryCode);
    },
    handleProgramChange: (nextProg: string) => {
      s.setProgramId(nextProg);
      setFeeFrom(derived.selectedUniversity, derived.selectedUniversity?.programs.find((p) => p.id === nextProg), derived.selectedCountryCode);
    },
  };
}

function useSubmitAndInlineHandlers(
  opts: { onClose: () => void; studentId: string; bundle: StudentApplicationsBundle },
  s: FormBaseState,
  derived: FormDerived,
  setFeeFrom: (u: CascadeUniversityOption | undefined, p: CascadeProgramOption | undefined, cCode: string) => void,
) {
  const t = useTranslations("applications");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  return {
    handleInlineUniversityCreated: (u: CascadeUniversityOption) => {
      const setter = u.kind === "training_center" ? s.setCentresByCountry : s.setCatalogByCountry;
      setter((prev) => new Map(prev).set(u.countryId, [...(prev.get(u.countryId) ?? []), u].sort((a, b) => a.name.localeCompare(b.name))));
      s.setCountryId(u.countryId); s.setUniversityId(u.id); s.setProgramId(""); s.setAcknowledgedVisaRisk(false);
      setFeeFrom(u, undefined, derived.countryCodeMap.get(u.countryId) ?? "");
    },
    handleInlineProgramCreated: (p: CascadeProgramOption) => {
      const setter = s.targetType === "training_center" ? s.setCentresByCountry : s.setCatalogByCountry;
      setter((prev) => new Map(prev).set(s.countryId, (prev.get(s.countryId) ?? []).map((u) => (u.id === p.universityId ? { ...u, programs: [...u.programs, p] } : u))));
      s.setProgramId(p.id); setFeeFrom(derived.selectedUniversity, p, derived.selectedCountryCode);
    },
    copyFromPreviousApplication: () => { s.setDocumentTypeIds(resolvePreviousApplicationDocumentIds(opts.bundle.applications)); toast({ title: t("toasts.copiedPreviousDocs"), tone: "info" }); },
    handleSubmit: async (e: React.FormEvent) => {
      e.preventDefault();
      if (!s.universityId) return toast({ title: t("errors.universityRequired"), tone: "danger" });
      if (isTrainingCentreRisky(derived.selectedUniversity) && !s.acknowledgedVisaRisk) {
        return toast({ title: t("errors.visaRiskAckRequired"), tone: "danger" });
      }
      const parsedFee = parseSubmittedFee(s.isFree, s.amountText, s.currency);
      if (!parsedFee.ok) return toast({ title: t("errors.invalidAmount"), tone: "danger" });
      s.setSubmitting(true);
      const res = await createApplicationAction({
        studentId: opts.studentId, universityId: s.universityId, programId: s.programId,
        platformId: s.targetType === "training_center" ? "" : s.platformId,
        appliedOn: s.appliedOn, isFree: s.isFree, expectedFeeAmount: parsedFee.amount,
        expectedFeeCurrency: s.isFree ? null : s.currency, status: "preparing", note: s.note,
        documentTypeIds: s.documentTypeIds, acknowledgedVisaRisk: s.acknowledgedVisaRisk, locale,
      });
      s.setSubmitting(false);
      if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
      toast({ title: t("toasts.applicationCreated"), tone: "success" }); opts.onClose(); router.refresh();
    },
  };
}

export function useNewApplicationForm(opts: {
  onClose: () => void; studentId: string; studentCountryId: string; studentLevelId: string;
  studentStudyPath?: "university" | "training_center" | "both";
  studentDesiredFieldId: string | null; bundle: StudentApplicationsBundle; preselectedUniversityId?: string | null;
}) {
  const s = useApplicationBaseState(opts);
  const countryCodeMap = React.useMemo(() => new Map(opts.bundle.countries.map((c) => [c.id, c.code])), [opts.bundle.countries]);
  const levelCodeMap = React.useMemo(() => new Map(opts.bundle.levels.map((l) => [l.id, l.code])), [opts.bundle.levels]);
  const activeMap = s.targetType === "training_center" ? s.centresByCountry : s.catalogByCountry;
  const countryUniversities = React.useMemo(() => activeMap.get(s.countryId) ?? [], [activeMap, s.countryId]);
  const selectedLevelCode = levelCodeMap.get(s.levelId) ?? "";
  const selectedCountryCode = countryCodeMap.get(s.countryId) ?? "";
  const filteredUniversities = React.useMemo(
    () => filterCascadeUniversities(countryUniversities, { countryId: s.countryId, levelId: s.levelId, levelCode: selectedLevelCode, studyFieldId: s.studyFieldId, targetType: s.targetType }),
    [countryUniversities, s.countryId, s.levelId, selectedLevelCode, s.studyFieldId, s.targetType],
  );
  const selectedUniversity = React.useMemo(() => filteredUniversities.find((u) => u.id === s.universityId), [filteredUniversities, s.universityId]);
  const selectedProgram = React.useMemo(() => selectedUniversity?.programs.find((p) => p.id === s.programId), [selectedUniversity, s.programId]);
  const derived: FormDerived = { countryCodeMap, levelCodeMap, countryUniversities, selectedLevelCode, selectedCountryCode, filteredUniversities, selectedUniversity };
  const setFeeFrom = (u: CascadeUniversityOption | undefined, p: CascadeProgramOption | undefined, cCode: string) => {
    const f = computeFeeFields(u, p, cCode);
    s.setIsFree(f.isFree); s.setCurrency(f.currency); s.setAmountText(f.amountText);
  };
  const filterHandlers = useCascadeFilterHandlers(opts.bundle, s, derived, setFeeFrom);
  const submitHandlers = useSubmitAndInlineHandlers(opts, s, derived, setFeeFrom);

  return {
    targetType: s.targetType, loadingCountry: s.loadingCountry, countryId: s.countryId, levelId: s.levelId, studyFieldId: s.studyFieldId,
    universityId: s.universityId, programId: s.programId, platformId: s.platformId, setPlatformId: s.setPlatformId,
    appliedOn: s.appliedOn, setAppliedOn: s.setAppliedOn, isFree: s.isFree, setIsFree: s.setIsFree,
    amountText: s.amountText, setAmountText: s.setAmountText, currency: s.currency, setCurrency: s.setCurrency,
    note: s.note, setNote: s.setNote, acknowledgedVisaRisk: s.acknowledgedVisaRisk, setAcknowledgedVisaRisk: s.setAcknowledgedVisaRisk,
    documentTypeIds: s.documentTypeIds, setDocumentTypeIds: s.setDocumentTypeIds,
    submitting: s.submitting, selectedLevelCode, selectedCountryCode, filteredUniversities, selectedUniversity, selectedProgram,
    visaRiskBlocked: isTrainingCentreRisky(selectedUniversity) && !s.acknowledgedVisaRisk,
    ...filterHandlers, ...submitHandlers,
  };
}
