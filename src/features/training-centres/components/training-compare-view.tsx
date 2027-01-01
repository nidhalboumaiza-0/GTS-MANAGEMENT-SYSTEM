"use client";

import * as React from "react";
import { ArrowLeft, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import { CountryLabel } from "@/components/ui/country-flag";
import { Link, useRouter } from "@/i18n/navigation";
import type { TrainingCentreDetail, TrainingPickerOption } from "../types";
import { OwnershipBadge, TriStateBadge } from "./training-badges";

function CompareCard({ c, onRemove }: { c: TrainingCentreDetail; onRemove: () => void }) {
  const t = useTranslations("trainingCentres");
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2 pb-3">
        <div className="min-w-0 space-y-1">
          <CardTitle className="text-base"><Link dir="auto" href={`/training-centres/${c.id}`} className="break-words hover:text-primary hover:underline">{c.name}</Link></CardTitle>
          <CountryLabel code={c.countryCode} name={c.countryName} size="sm" className="text-xs text-muted-foreground" />
        </div>
        <Button type="button" variant="ghost" size="icon" aria-label={t("compare.remove")} onClick={onRemove}><X className="size-4" aria-hidden="true" /></Button>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="flex flex-wrap gap-1.5">
          <TriStateBadge kind="visa" value={c.studentVisa} />
          <TriStateBadge kind="nonEu" value={c.acceptsNonEu} />
          <OwnershipBadge ownership={c.ownership} />
        </div>
        <dl className="space-y-2 border-t border-border pt-3 text-xs">
          <div><dt className="text-muted-foreground">{t("detail.minimumDiploma")}</dt><dd className="text-foreground">{c.minimumDiploma ?? "—"}</dd></div>
          <div><dt className="text-muted-foreground">{t("detail.languageLevel")}</dt><dd className="text-foreground">{c.languageLevel ?? "—"}</dd></div>
          <div><dt className="text-muted-foreground">{t("detail.ageRequirement")}</dt><dd className="text-foreground">{c.ageRequirement ?? "—"}</dd></div>
          <div><dt className="text-muted-foreground">{t("programmes.colName")}</dt><dd className="tabular-nums text-foreground">{t("list.programmesCount", { count: c.programmes.length })}</dd></div>
        </dl>
      </CardContent>
    </Card>
  );
}

export function TrainingCompareView({ selected, pickerOptions }: { selected: TrainingCentreDetail[]; pickerOptions: TrainingPickerOption[] }) {
  const t = useTranslations("trainingCentres");
  const router = useRouter();
  const [pickId, setPickId] = React.useState("");
  const available = pickerOptions.filter((o) => !selected.some((s) => s.id === o.id)).map((o) => ({ value: o.id, label: `${o.name} (${o.countryName})` }));
  const updateIds = (ids: string[]) => router.push(ids.length > 0 ? `/training-centres/compare?ids=${ids.join(",")}` : "/training-centres/compare");

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Link href="/training-centres" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" /><span>{t("actions.backToHome")}</span>
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("compare.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("compare.subtitle")}</p>
      </div>
      {selected.length < 3 ? (
        <div className="max-w-md">
          <Combobox value={pickId} onValueChange={(id) => { if (!id) return; setPickId(""); updateIds([...selected.map((s) => s.id), id]); }} options={available} placeholder={t("compare.addPlaceholder")} searchPlaceholder={t("filters.searchPlaceholder")} />
        </div>
      ) : null}
      {selected.length === 0 ? (
        <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">{t("compare.empty")}</CardContent></Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {selected.map((c) => <CompareCard key={c.id} c={c} onRemove={() => updateIds(selected.filter((x) => x.id !== c.id).map((x) => x.id))} />)}
        </div>
      )}
    </div>
  );
}
