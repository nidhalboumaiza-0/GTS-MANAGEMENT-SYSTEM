"use client";

import * as React from "react";
import type { TeachingLanguage } from "../importer";
import type { UniversityCountryOption, UniversityDetail, UniversityKind } from "../types";

export interface UniversityFormState {
  kind: UniversityKind;
  name: string;
  countryId: string;
  city: string;
  region: string;
  websiteUrl: string;
  applicationUrl: string;
  contactEmail: string;
  phone: string;
  offersDoctorate: boolean;
  teachingLanguages: TeachingLanguage[];
  levelIds: string[];
  studyFieldIds: string[];
  howToApply: string;
  languageRequirement: string;
  notes: string;
  isFree: boolean;
  defaultFeeAmount: number | null;
  feeCurrency: string | null;
  requiredDocumentsList: string[];
  draftPrograms: Array<{ name: string; level?: string | null }>;
}

export function toggleInList<T>(list: T[], val: T): T[] {
  return list.includes(val) ? list.filter((x) => x !== val) : [...list, val];
}

function strOrEmpty(v: string | null | undefined): string {
  return v ?? "";
}

function safeDomainUrl(domain: string | undefined): string {
  const clean = domain?.trim().toLowerCase().replace(/[^a-z0-9.-]/g, "") ?? "";
  return clean && clean.includes(".") ? `https://${clean}` : "";
}

/** C2: For a new university, start with NO country unless provided explicitly via ?country= in URL. */
export function buildInitialFormState(
  initial: UniversityDetail | undefined,
  countries: UniversityCountryOption[],
  defaultCountryCode: string | undefined,
  defaultDomain?: string,
  defaultEmail?: string,
): UniversityFormState {
  const urlCountry = defaultCountryCode ? (countries.find((c) => c.code === defaultCountryCode)?.id ?? "") : "";
  if (!initial) {
    return {
      kind: "university", name: "", countryId: urlCountry, city: "", region: "",
      websiteUrl: safeDomainUrl(defaultDomain), applicationUrl: "", contactEmail: defaultEmail ?? "", phone: "",
      offersDoctorate: false, teachingLanguages: [], levelIds: [], studyFieldIds: [],
      howToApply: "", languageRequirement: "", notes: "",
      isFree: false, defaultFeeAmount: null, feeCurrency: null, requiredDocumentsList: [], draftPrograms: [],
    };
  }
  return {
    kind: initial.kind, name: initial.name, countryId: initial.countryId,
    city: strOrEmpty(initial.city), region: strOrEmpty(initial.region),
    websiteUrl: strOrEmpty(initial.websiteUrl), applicationUrl: strOrEmpty(initial.applicationUrl),
    contactEmail: strOrEmpty(initial.contactEmail), phone: strOrEmpty(initial.phone),
    offersDoctorate: initial.offersDoctorate, teachingLanguages: initial.teachingLanguages,
    levelIds: initial.levels.map((l) => l.id), studyFieldIds: initial.fields.map((f) => f.id),
    howToApply: strOrEmpty(initial.howToApply), languageRequirement: strOrEmpty(initial.languageRequirement),
    notes: strOrEmpty(initial.notes),
    isFree: initial.isFree,
    defaultFeeAmount: initial.defaultFeeAmount ?? null, feeCurrency: initial.feeCurrency ?? null,
    requiredDocumentsList: [], draftPrograms: [],
  };
}

export function CheckboxPillGrid<T extends string>({
  title, options, selected, onToggle,
}: {
  title: string; options: Array<{ value: T; label: string }>; selected: T[]; onToggle: (val: T) => void;
}) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-foreground">{title}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((opt) => (
          <label key={opt.value} className="inline-flex min-h-touch cursor-pointer items-center gap-2 rounded-control border border-border bg-surface px-3 py-1.5 text-sm text-foreground sm:min-h-control-sm">
            <input type="checkbox" checked={selected.includes(opt.value)} onChange={() => onToggle(opt.value)} className="size-4 accent-primary" />
            <span>{opt.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
