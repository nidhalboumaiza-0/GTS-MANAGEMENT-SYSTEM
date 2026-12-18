"use client";

import * as React from "react";
import { Copy, Info, Save } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { CountryFlag, CountryLabel } from "@/components/ui/country-flag";
import { FormField } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { saveMatrixRequirementsAction } from "../matrix-actions";
import {
  getConfigLocalizedName,
  type ConfigCountry,
  type ConfigLevel,
  type ConfigRequirement,
  type MatrixDocumentState,
  type RequirementsMatrixData,
} from "../types";
import { CopyRequirementsDialog } from "./copy-requirements-dialog";
import { RequirementsMatrixTable } from "./requirements-matrix-table";

function buildPairStateMap(requirements: ConfigRequirement[], countryId: string, levelId: string): Record<string, MatrixDocumentState> {
  const map: Record<string, MatrixDocumentState> = {};
  for (const r of requirements) {
    if (r.countryId === countryId && r.levelId === levelId) {
      map[r.documentTypeId] = { documentTypeId: r.documentTypeId, required: true, needsTranslation: r.needsTranslation };
    }
  }
  return map;
}

function areStateMapsEqual(a: Record<string, MatrixDocumentState>, b: Record<string, MatrixDocumentState>): boolean {
  const keysA = Object.keys(a).filter((k) => a[k].required);
  const keysB = Object.keys(b).filter((k) => b[k].required);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((k) => b[k]?.required && b[k].needsTranslation === a[k].needsTranslation);
}

function MatrixFiltersCard(p: {
  countryId: string;
  levelId: string;
  countries: ConfigCountry[];
  levels: ConfigLevel[];
  locale: AppLocale;
  onCountryChange: (id: string) => void;
  onLevelChange: (id: string) => void;
  onOpenCopy: () => void;
}) {
  const t = useTranslations("config");
  const countryOptions: ComboboxOption[] = p.countries.map((c) => ({
    value: c.id,
    label: getConfigLocalizedName(c, p.locale),
    icon: <CountryFlag code={c.code} size="sm" />,
    keywords: `${c.nameFr} ${c.nameEn} ${c.nameAr} ${c.code}`,
  }));
  return (
    <div className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
        <FormField id="matrix-country" label={t("matrix.countryLabel")}>
          <Combobox id="matrix-country" clearable={false} options={countryOptions} value={p.countryId} placeholder={t("matrix.countryPlaceholder")} searchPlaceholder={t("matrix.searchCountryPlaceholder")} onValueChange={(v) => { if (v) p.onCountryChange(v); }} />
        </FormField>
        <FormField id="matrix-level" label={t("matrix.levelLabel")}>
          <Select value={p.levelId} onValueChange={p.onLevelChange}>
            <SelectTrigger id="matrix-level"><SelectValue placeholder={t("matrix.levelPlaceholder")} /></SelectTrigger>
            <SelectContent>{p.levels.map((l) => <SelectItem key={l.id} value={l.id}>{getConfigLocalizedName(l, p.locale)}</SelectItem>)}</SelectContent>
          </Select>
        </FormField>
      </div>
      <Button type="button" variant="outline" onClick={p.onOpenCopy}>
        <Copy className="size-4" aria-hidden="true" />
        <span>{t("matrix.copyButton")}</span>
      </Button>
    </div>
  );
}

function MatrixImpactBanner(p: {
  country: ConfigCountry;
  level: ConfigLevel;
  openCount: number;
  dirty: boolean;
  saving: boolean;
  locale: AppLocale;
  onSave: () => void;
}) {
  const t = useTranslations("config");
  return (
    <div className="flex flex-col gap-3 rounded-card border border-warning-border bg-warning-bg p-3.5 text-sm text-warning-fg sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-2.5">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5 font-medium">
            <CountryLabel code={p.country.code} name={getConfigLocalizedName(p.country, p.locale)} size="sm" />
            <span aria-hidden="true">·</span>
            <span>{getConfigLocalizedName(p.level, p.locale)}</span>
          </div>
          <p className="text-xs">{t("matrix.openFilesNotice", { count: p.openCount })}</p>
        </div>
      </div>
      <Button type="button" disabled={p.saving || !p.dirty} onClick={p.onSave}>
        <Save className="size-4" aria-hidden="true" />
        <span>{p.saving ? t("actions.saving") : t("matrix.saveButton")}</span>
      </Button>
    </div>
  );
}

export function RequirementsMatrixView({ data }: { data: RequirementsMatrixData }) {
  const t = useTranslations("config");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const activeCountries = data.countries.filter((c) => c.isActive);
  const activeLevels = data.levels.filter((l) => l.isActive);
  const [countryId, setCountryId] = React.useState(activeCountries[0]?.id ?? "");
  const [levelId, setLevelId] = React.useState(activeLevels[0]?.id ?? "");
  const pairKey = `${countryId}:${levelId}`;
  const savedMap = React.useMemo(() => buildPairStateMap(data.requirements, countryId, levelId), [data.requirements, countryId, levelId]);
  const [draftOverride, setDraftOverride] = React.useState<{ key: string; map: Record<string, MatrixDocumentState> } | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [copyOpen, setCopyOpen] = React.useState(false);

  const draftMap = draftOverride?.key === pairKey ? draftOverride.map : savedMap;
  const openCount = data.openCountsByPair[pairKey] ?? 0;
  const selectedCountry = data.countries.find((c) => c.id === countryId);
  const selectedLevel = data.levels.find((l) => l.id === levelId);

  function updateDraft(updater: (current: Record<string, MatrixDocumentState>) => Record<string, MatrixDocumentState>) {
    setDraftOverride((prev) => ({ key: pairKey, map: updater(prev?.key === pairKey ? prev.map : savedMap) }));
  }

  async function handleSave() {
    setSaving(true);
    const items = Object.values(draftMap).filter((i) => i.required).map((i) => ({ documentTypeId: i.documentTypeId, needsTranslation: i.needsTranslation }));
    const res = await saveMatrixRequirementsAction({ countryId, levelId, items, locale });
    setSaving(false);
    if (res.errorKey) { toast({ title: t("errors.actionFailed"), tone: "danger" }); return; }
    setDraftOverride(null);
    toast({ title: t("matrix.toasts.savedTitle"), description: t("matrix.toasts.savedDescription", { count: res.affectedOpenStudents ?? openCount }), tone: "success" });
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <MatrixFiltersCard countryId={countryId} levelId={levelId} countries={activeCountries} levels={activeLevels} locale={locale} onCountryChange={setCountryId} onLevelChange={setLevelId} onOpenCopy={() => setCopyOpen(true)} />
      {selectedCountry && selectedLevel ? <MatrixImpactBanner country={selectedCountry} level={selectedLevel} openCount={openCount} dirty={!areStateMapsEqual(draftMap, savedMap)} saving={saving} locale={locale} onSave={handleSave} /> : null}
      <RequirementsMatrixTable
        documentTypes={data.documentTypes}
        stateMap={draftMap}
        onToggleRequired={(id, req) => updateDraft((p) => ({ ...p, [id]: { documentTypeId: id, required: req, needsTranslation: req ? (p[id]?.needsTranslation ?? false) : false } }))}
        onToggleTranslation={(id, tr) => updateDraft((p) => ({ ...p, [id]: { documentTypeId: id, required: p[id]?.required ?? true, needsTranslation: tr } }))}
      />
      <CopyRequirementsDialog open={copyOpen} defaultCountryId={countryId} defaultLevelId={levelId} data={data} onOpenChange={setCopyOpen} />
    </div>
  );
}
