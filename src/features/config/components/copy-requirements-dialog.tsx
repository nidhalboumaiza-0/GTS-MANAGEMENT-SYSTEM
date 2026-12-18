"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { CountryFlag } from "@/components/ui/country-flag";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { copyRequirementsAction } from "../matrix-actions";
import { computeCopyPreview } from "../requirement-copy";
import {
  getConfigLocalizedName,
  type CopyRequirementsMode,
  type CopyRequirementsScope,
  type CopyTargetPair,
  type RequirementsMatrixData,
} from "../types";
import { CopyPreviewList } from "./copy-preview-list";
import {
  buildCopyTargetOptions,
  CopyModeSelector,
  CopyTargetsChecklist,
} from "./copy-targets-selector";

function useCopyPreviewComputation(params: {
  scope: CopyRequirementsScope;
  srcCountryId: string;
  srcLevelId: string;
  mode: CopyRequirementsMode;
  selectedKeys: string[];
  data: RequirementsMatrixData;
}) {
  const { scope, srcCountryId, srcLevelId, mode, selectedKeys, data } = params;
  const activeCountries = data.countries.filter((c) => c.isActive);
  const activeLevels = data.levels.filter((l) => l.isActive);
  const targetOptions = React.useMemo(
    () => buildCopyTargetOptions({ scope, sourceCountryId: srcCountryId, sourceLevelId: srcLevelId, countries: activeCountries, levels: activeLevels }),
    [scope, srcCountryId, srcLevelId, activeCountries, activeLevels],
  );
  const targets: CopyTargetPair[] = React.useMemo(
    () => targetOptions.filter((o) => selectedKeys.includes(o.key)).map((o) => ({ countryId: o.country.id, levelId: o.level?.id ?? null })),
    [targetOptions, selectedKeys],
  );
  const previews = React.useMemo(
    () => computeCopyPreview({ sourceCountryId: srcCountryId, sourceLevelId: scope === "whole_country" ? null : srcLevelId, mode, targets, countries: data.countries, levels: activeLevels, documentTypes: data.documentTypes, requirements: data.requirements, openCountsByPair: data.openCountsByPair }),
    [srcCountryId, scope, srcLevelId, mode, targets, data, activeLevels],
  );
  return { activeCountries, activeLevels, targetOptions, targets, previews };
}

function CopySourceSelectors(p: {
  scope: CopyRequirementsScope;
  srcCountryId: string;
  srcLevelId: string;
  countries: RequirementsMatrixData["countries"];
  levels: RequirementsMatrixData["levels"];
  locale: AppLocale;
  onScopeChange: (scope: CopyRequirementsScope) => void;
  onCountryChange: (id: string) => void;
  onLevelChange: (id: string) => void;
}) {
  const t = useTranslations("config");
  const countryOptions: ComboboxOption[] = p.countries.map((c) => ({
    value: c.id,
    label: getConfigLocalizedName(c, p.locale),
    icon: <CountryFlag code={c.code} size="sm" />,
    keywords: `${c.nameFr} ${c.nameEn} ${c.nameAr} ${c.code}`,
  }));

  return (
    <>
      <FormField id="copy-scope" label={t("copy.scopeLabel")}>
        <Select value={p.scope} onValueChange={(v) => p.onScopeChange(v as CopyRequirementsScope)}>
          <SelectTrigger id="copy-scope"><SelectValue placeholder={t("copy.scopePlaceholder")} /></SelectTrigger>
          <SelectContent>
            <SelectItem value="country_level">{t("copy.scopes.country_level")}</SelectItem>
            <SelectItem value="same_country_level">{t("copy.scopes.same_country_level")}</SelectItem>
            <SelectItem value="whole_country">{t("copy.scopes.whole_country")}</SelectItem>
          </SelectContent>
        </Select>
      </FormField>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FormField id="copy-src-country" label={t("copy.sourceCountryLabel")}>
          <Combobox id="copy-src-country" clearable={false} options={countryOptions} value={p.srcCountryId} placeholder={t("matrix.countryPlaceholder")} searchPlaceholder={t("matrix.searchCountryPlaceholder")} onValueChange={(v) => { if (v) p.onCountryChange(v); }} />
        </FormField>
        {p.scope !== "whole_country" ? (
          <FormField id="copy-src-level" label={t("copy.sourceLevelLabel")}>
            <Select value={p.srcLevelId} onValueChange={p.onLevelChange}>
              <SelectTrigger id="copy-src-level"><SelectValue placeholder={t("matrix.levelPlaceholder")} /></SelectTrigger>
              <SelectContent>{p.levels.map((l) => <SelectItem key={l.id} value={l.id}>{getConfigLocalizedName(l, p.locale)}</SelectItem>)}</SelectContent>
            </Select>
          </FormField>
        ) : null}
      </div>
    </>
  );
}

function CopyWizardBody({
  defaultCountryId,
  defaultLevelId,
  data,
  onClose,
}: {
  defaultCountryId: string;
  defaultLevelId: string;
  data: RequirementsMatrixData;
  onClose: () => void;
}) {
  const t = useTranslations("config");
  const tCommon = useTranslations("common");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [scope, setScope] = React.useState<CopyRequirementsScope>("country_level");
  const [srcCountryId, setSrcCountryId] = React.useState(defaultCountryId);
  const [srcLevelId, setSrcLevelId] = React.useState(defaultLevelId);
  const [mode, setMode] = React.useState<CopyRequirementsMode>("add");
  const [selectedKeys, setSelectedKeys] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);

  const computed = useCopyPreviewComputation({ scope, srcCountryId, srcLevelId, mode, selectedKeys, data });

  async function handleConfirm() {
    if (computed.targets.length === 0) return;
    setSaving(true);
    const res = await copyRequirementsAction({ sourceCountryId: srcCountryId, sourceLevelId: scope === "whole_country" ? null : srcLevelId, mode, targets: computed.targets, locale });
    setSaving(false);
    if (res.errorKey) { toast({ title: t(`errors.${res.errorKey}`), tone: "danger" }); return; }
    toast({ title: t("copy.toasts.doneTitle"), description: t("copy.toasts.doneDescription", { count: res.summary?.targetsCount ?? computed.targets.length, open: res.summary?.affectedOpenStudents ?? 0 }), tone: "success" });
    onClose();
    router.refresh();
  }

  return (
    <>
      <div className="mt-4 space-y-4">
        <CopySourceSelectors scope={scope} srcCountryId={srcCountryId} srcLevelId={srcLevelId} countries={computed.activeCountries} levels={computed.activeLevels} locale={locale} onScopeChange={(s) => { setScope(s); setSelectedKeys([]); }} onCountryChange={(id) => { setSrcCountryId(id); setSelectedKeys([]); }} onLevelChange={(id) => { setSrcLevelId(id); setSelectedKeys([]); }} />
        <CopyModeSelector mode={mode} onChange={setMode} />
        <CopyTargetsChecklist options={computed.targetOptions} selectedKeys={selectedKeys} onToggleKey={(k) => setSelectedKeys((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]))} />
        <CopyPreviewList previews={computed.previews} />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>{tCommon("cancel")}</Button>
        <Button type="button" disabled={saving || selectedKeys.length === 0} onClick={handleConfirm}>{saving ? t("actions.saving") : t("copy.confirmButton")}</Button>
      </DialogFooter>
    </>
  );
}

export function CopyRequirementsDialog({
  open,
  defaultCountryId,
  defaultLevelId,
  data,
  onOpenChange,
}: {
  open: boolean;
  defaultCountryId: string;
  defaultLevelId: string;
  data: RequirementsMatrixData;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("config");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-dialog-max-h overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("copy.title")}</DialogTitle>
          <DialogDescription>{t("copy.description")}</DialogDescription>
        </DialogHeader>
        {open ? <CopyWizardBody key={`${defaultCountryId}:${defaultLevelId}`} defaultCountryId={defaultCountryId} defaultLevelId={defaultLevelId} data={data} onClose={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}
