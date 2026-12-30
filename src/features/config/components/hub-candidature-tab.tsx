"use client";

import * as React from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import type { AppLocale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import type { RequirementsHubData } from "../requirements-hub-types";
import { getConfigLocalizedName, type ConfigCountry, type ConfigLevel } from "../types";
import { CopyRequirementsDialog } from "./copy-requirements-dialog";
import { HubBaseCard } from "./hub-base-card";
import { HubCellEditor } from "./hub-cell-editor";

function OverviewCellButton(p: { selected: boolean; count: number; baseCount: number; verified: boolean; label: string; onClick: () => void }) {
  const t = useTranslations("config.hub");
  const isEmpty = p.count === 0;
  return (
    <button type="button" onClick={p.onClick} aria-label={p.label} className={cn("flex w-full flex-col items-start gap-1 rounded-control border p-2.5 text-start transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", p.selected ? "border-primary bg-primary-subtle" : "border-border bg-surface hover:border-primary-border hover:bg-surface-subtle")}>
      <div className="flex w-full items-center justify-between gap-1">
        <span className="text-sm font-semibold tabular-nums text-foreground">{p.baseCount + p.count}</span>
        {p.verified ? <CheckCircle2 className="size-3.5 text-success-fg" aria-hidden="true" /> : <AlertTriangle className="size-3.5 text-warning-fg" aria-hidden="true" />}
      </div>
      {isEmpty ? <Badge tone="warning" className="text-xs">{t("toComplete")}</Badge> : <span className="text-xs text-muted-foreground">{p.verified ? t("verifiedShort") : t("notVerifiedShort")}</span>}
    </button>
  );
}

interface GridProps {
  countries: ConfigCountry[]; levels: ConfigLevel[]; data: RequirementsHubData;
  selectedCountryId: string; selectedLevelId: string; locale: AppLocale;
  countMap: Map<string, number>; baseCountFor: (levelId: string) => number;
  onSelect: (countryId: string, levelId: string) => void;
}

function DesktopOverviewTable(p: GridProps) {
  const t = useTranslations("config.hub");
  return (
    <div className="hidden overflow-x-auto md:block">
      <table className="w-full border-collapse text-sm">
        <thead><tr className="border-b border-border text-start"><th className="py-2 pe-3 text-start font-medium text-muted-foreground">{t("countryColumn")}</th>{p.levels.map((l) => <th key={l.id} className="px-1.5 py-2 text-start font-medium text-muted-foreground">{getConfigLocalizedName(l, p.locale)}</th>)}</tr></thead>
        <tbody className="divide-y divide-border">
          {p.countries.map((c) => (
            <tr key={c.id}>
              <td className="py-2 pe-3"><CountryLabel code={c.code} name={getConfigLocalizedName(c, p.locale)} size="sm" /></td>
              {p.levels.map((l) => {
                const k = `${c.id}:${l.id}`;
                return <td key={l.id} className="p-1.5"><OverviewCellButton selected={p.selectedCountryId === c.id && p.selectedLevelId === l.id} count={p.countMap.get(k) ?? 0} baseCount={p.baseCountFor(l.id)} verified={Boolean(p.data.cellVerifications[k]?.verifiedAt)} label={`${getConfigLocalizedName(c, p.locale)} — ${getConfigLocalizedName(l, p.locale)}`} onClick={() => p.onSelect(c.id, l.id)} /></td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MobileOverviewList(p: GridProps) {
  return (
    <div className="space-y-4 md:hidden">
      {p.countries.map((c) => (
        <div key={c.id} className="space-y-2 rounded-control border border-border p-3">
          <CountryLabel code={c.code} name={getConfigLocalizedName(c, p.locale)} size="sm" />
          <div className="grid grid-cols-2 gap-2">
            {p.levels.map((l) => {
              const k = `${c.id}:${l.id}`;
              return (
                <div key={l.id} className="space-y-1">
                  <span className="text-xs font-medium text-muted-foreground">{getConfigLocalizedName(l, p.locale)}</span>
                  <OverviewCellButton selected={p.selectedCountryId === c.id && p.selectedLevelId === l.id} count={p.countMap.get(k) ?? 0} baseCount={p.baseCountFor(l.id)} verified={Boolean(p.data.cellVerifications[k]?.verifiedAt)} label={`${getConfigLocalizedName(c, p.locale)} — ${getConfigLocalizedName(l, p.locale)}`} onClick={() => p.onSelect(c.id, l.id)} />
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function OverviewGrid(p: Omit<GridProps, "countMap" | "baseCountFor">) {
  const t = useTranslations("config.hub");
  const countMap = new Map<string, number>();
  for (const r of p.data.requirements) countMap.set(`${r.countryId}:${r.levelId}`, (countMap.get(`${r.countryId}:${r.levelId}`) ?? 0) + 1);
  const baseCountFor = (levelId: string) => p.data.baseRequirements.filter((b) => !b.levelId || b.levelId === levelId).length;
  return (
    <Card>
      <CardHeader><CardTitle>{t("overviewTitle")}</CardTitle></CardHeader>
      <CardContent><DesktopOverviewTable {...p} countMap={countMap} baseCountFor={baseCountFor} /><MobileOverviewList {...p} countMap={countMap} baseCountFor={baseCountFor} /></CardContent>
    </Card>
  );
}

export function HubCandidatureTab({ data }: { data: RequirementsHubData }) {
  const locale = useLocale() as AppLocale;
  const activeCountries = data.countries.filter((c) => c.isActive);
  const activeLevels = data.levels.filter((l) => l.isActive);
  const [countryId, setCountryId] = React.useState(activeCountries[0]?.id ?? "");
  const [levelId, setLevelId] = React.useState(activeLevels[0]?.id ?? "");
  const [copyOpen, setCopyOpen] = React.useState(false);
  const selectedCountry = activeCountries.find((c) => c.id === countryId);
  const selectedLevel = activeLevels.find((l) => l.id === levelId);
  const cellKey = `${countryId}:${levelId}`;
  return (
    <div className="space-y-5">
      <HubBaseCard items={data.baseRequirements} verification={data.baseVerification} documentTypes={data.documentTypes} levels={activeLevels} />
      <OverviewGrid countries={activeCountries} levels={activeLevels} data={data} selectedCountryId={countryId} selectedLevelId={levelId} locale={locale} onSelect={(c, l) => { setCountryId(c); setLevelId(l); }} />
      {selectedCountry && selectedLevel ? <HubCellEditor country={selectedCountry} level={selectedLevel} openCount={data.openCountsByPair[cellKey] ?? 0} baseRequirements={data.baseRequirements} savedRequirements={data.requirements.filter((r) => r.countryId === countryId && r.levelId === levelId)} verification={data.cellVerifications[cellKey] ?? null} documentTypes={data.documentTypes} onOpenCopy={() => setCopyOpen(true)} /> : null}
      <CopyRequirementsDialog open={copyOpen} defaultCountryId={countryId} defaultLevelId={levelId} data={data} onOpenChange={setCopyOpen} />
    </div>
  );
}
