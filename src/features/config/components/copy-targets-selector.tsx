"use client";

import { useLocale, useTranslations } from "next-intl";
import { CountryLabel } from "@/components/ui/country-flag";
import type { AppLocale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import {
  getConfigLocalizedName,
  type ConfigCountry,
  type ConfigLevel,
  type CopyRequirementsMode,
  type CopyRequirementsScope,
} from "../types";

export interface CopyTargetOption {
  key: string;
  country: ConfigCountry;
  level: ConfigLevel | null;
}

export function buildCopyTargetOptions(params: {
  scope: CopyRequirementsScope;
  sourceCountryId: string;
  sourceLevelId: string;
  countries: ConfigCountry[];
  levels: ConfigLevel[];
}): CopyTargetOption[] {
  const { scope, sourceCountryId, sourceLevelId, countries, levels } = params;
  if (scope === "whole_country") {
    return countries.filter((c) => c.id !== sourceCountryId).map((c) => ({ key: c.id, country: c, level: null }));
  }
  if (scope === "same_country_level") {
    const srcCountry = countries.find((c) => c.id === sourceCountryId);
    return srcCountry ? levels.filter((l) => l.id !== sourceLevelId).map((l) => ({ key: `${srcCountry.id}:${l.id}`, country: srcCountry, level: l })) : [];
  }
  const options: CopyTargetOption[] = [];
  for (const l of levels) {
    for (const c of countries) {
      if (c.id === sourceCountryId && l.id === sourceLevelId) continue;
      options.push({ key: `${c.id}:${l.id}`, country: c, level: l });
    }
  }
  return options;
}

export function CopyModeSelector({ mode, onChange }: { mode: CopyRequirementsMode; onChange: (mode: CopyRequirementsMode) => void }) {
  const t = useTranslations("config");
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-foreground">{t("copy.modeLabel")}</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {(["add", "replace"] as const).map((m) => (
          <label key={m} className={cn("flex min-h-touch cursor-pointer items-start gap-2.5 rounded-control border p-3 text-start transition-colors duration-fast", mode === m ? "border-primary bg-primary-subtle" : "border-border bg-surface hover:bg-muted/40")}>
            <input type="radio" name="copy-mode" value={m} checked={mode === m} onChange={() => onChange(m)} className="mt-0.5 size-4 accent-primary" />
            <span className="space-y-0.5">
              <span className="block text-sm font-medium text-foreground">{t(`copy.modes.${m}.title`)}</span>
              <span className="block text-xs text-muted-foreground">{t(`copy.modes.${m}.description`)}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function TargetOptionRow({
  opt,
  checked,
  locale,
  onToggle,
}: {
  opt: CopyTargetOption;
  checked: boolean;
  locale: AppLocale;
  onToggle: () => void;
}) {
  return (
    <label className={cn("flex min-h-touch cursor-pointer items-center gap-2 rounded-sm px-2.5 py-1.5 text-sm transition-colors duration-fast sm:min-h-control", checked ? "bg-primary-subtle text-foreground" : "hover:bg-muted")}>
      <input type="checkbox" checked={checked} onChange={onToggle} className="size-4 shrink-0 accent-primary" />
      <span className="flex min-w-0 items-center gap-1.5">
        <CountryLabel code={opt.country.code} name={getConfigLocalizedName(opt.country, locale)} size="sm" />
        {opt.level ? <span className="shrink-0 text-xs text-muted-foreground">· {getConfigLocalizedName(opt.level, locale)}</span> : null}
      </span>
    </label>
  );
}

export function CopyTargetsChecklist({
  options,
  selectedKeys,
  onToggleKey,
}: {
  options: CopyTargetOption[];
  selectedKeys: string[];
  onToggleKey: (key: string) => void;
}) {
  const t = useTranslations("config");
  const locale = useLocale() as AppLocale;
  const selected = new Set(selectedKeys);

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-foreground">{t("copy.targetsLabel")}</legend>
      <div className="grid max-h-44 grid-cols-1 gap-1.5 overflow-y-auto rounded-control border border-border bg-surface p-2 sm:grid-cols-2">
        {options.map((opt) => (
          <TargetOptionRow key={opt.key} opt={opt} checked={selected.has(opt.key)} locale={locale} onToggle={() => onToggleKey(opt.key)} />
        ))}
      </div>
    </fieldset>
  );
}
