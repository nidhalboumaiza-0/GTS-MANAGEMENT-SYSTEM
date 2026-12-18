"use client";

import { ArrowLeft, GitCompare } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import { CountryLabel } from "@/components/ui/country-flag";
import { EmptyState } from "@/components/ui/empty-state";
import { Link, useRouter } from "@/i18n/navigation";
import type { UniversityDetail, UniversityPickerOption } from "../types";

function ComparePickerSlot({
  slotIndex,
  selectedId,
  options,
  onSelect,
}: {
  slotIndex: number;
  selectedId: string;
  options: UniversityPickerOption[];
  onSelect: (id: string) => void;
}) {
  const t = useTranslations("universities.compare");
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-muted-foreground">
        {t("slotLabel", { index: slotIndex + 1 })}
      </label>
      <Combobox
        value={selectedId}
        onValueChange={onSelect}
        placeholder={t("pickPlaceholder")}
        options={[
          { value: "", label: t("clearSlot") },
          ...options.map((o) => ({ value: o.id, label: `${o.name} (${o.countryName})` })),
        ]}
      />
    </div>
  );
}

function CompareRowsTable({ selected }: { selected: UniversityDetail[] }) {
  const t = useTranslations("universities");
  const rows: Array<{ key: string; label: string; render: (u: UniversityDetail) => React.ReactNode }> = [
    { key: "country", label: t("compare.rows.country"), render: (u) => <CountryLabel code={u.countryCode} name={u.countryName} size="sm" /> },
    { key: "city", label: t("columns.city"), render: (u) => [u.city, u.region].filter(Boolean).join(", ") || "—" },
    { key: "levels", label: t("compare.rows.levels"), render: (u) => <div className="flex flex-wrap gap-1">{u.levels.map((l) => <Badge key={l.id} tone="neutral">{l.name}</Badge>)}</div> },
    { key: "languages", label: t("columns.languages"), render: (u) => <div className="flex flex-wrap gap-1">{u.teachingLanguages.map((l) => <Badge key={l} tone="info">{t(`languages.${l}`)}</Badge>)}</div> },
    { key: "doctorate", label: t("badges.doctorate"), render: (u) => t(u.offersDoctorate ? "detail.yes" : "detail.no") },
    { key: "docs", label: t("compare.rows.docs"), render: (u) => `L: ${u.requiredDocuments.licence.length} · M: ${u.requiredDocuments.master.length} · D: ${u.requiredDocuments.doctorate.length}` },
    { key: "howToApply", label: t("detail.howToApply"), render: (u) => <p dir="ltr" className="max-w-xs whitespace-pre-wrap text-xs">{u.howToApply || "—"}</p> },
    { key: "langReq", label: t("detail.languageRequirement"), render: (u) => <p dir="ltr" className="max-w-xs whitespace-pre-wrap text-xs">{u.languageRequirement || "—"}</p> },
  ];

  return (
    <div className="overflow-x-auto rounded-card border border-border bg-surface">
      <table className="w-full text-start text-sm">
        <thead className="border-b border-border bg-muted/40">
          <tr>
            <th className="p-3 text-start font-semibold text-foreground">{t("compare.rows.attribute")}</th>
            {selected.map((u) => (
              <th key={u.id} className="min-w-52 p-3 text-start font-semibold text-foreground">
                <Link href={`/universities/${u.id}`} className="hover:text-primary hover:underline">{u.name}</Link>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row" className="bg-muted/20 p-3 align-top text-start text-xs font-semibold text-muted-foreground">{row.label}</th>
              {selected.map((u) => <td key={u.id} className="p-3 align-top">{row.render(u)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CompareHeader() {
  const t = useTranslations("universities");
  return (
    <div className="space-y-1">
      <Button asChild variant="ghost" size="sm">
        <Link href="/universities">
          <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
          <span>{t("actions.backToExplorer")}</span>
        </Link>
      </Button>
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("compare.title")}</h1>
      <p className="text-sm text-muted-foreground">{t("compare.subtitle")}</p>
    </div>
  );
}

export function CompareUniversitiesView({
  selected,
  pickerOptions,
}: {
  selected: UniversityDetail[];
  pickerOptions: UniversityPickerOption[];
}) {
  const t = useTranslations("universities");
  const router = useRouter();
  const slots = [selected[0]?.id ?? "", selected[1]?.id ?? "", selected[2]?.id ?? ""];

  function handleSlotChange(slotIndex: number, nextId: string) {
    const next = [...slots];
    next[slotIndex] = nextId;
    const valid = [...new Set(next.filter(Boolean))];
    router.push(valid.length > 0 ? `/universities/compare?ids=${valid.join(",")}` : "/universities/compare");
  }

  return (
    <div className="space-y-5">
      <CompareHeader />
      <Card>
        <CardHeader><CardTitle className="text-base">{t("compare.selectTitle")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {[0, 1, 2].map((idx) => (
            <ComparePickerSlot key={idx} slotIndex={idx} selectedId={slots[idx]} options={pickerOptions} onSelect={(id) => handleSlotChange(idx, id)} />
          ))}
        </CardContent>
      </Card>
      {selected.length < 2 ? (
        <EmptyState icon={<GitCompare className="size-5" aria-hidden="true" />} title={t("compare.emptyTitle")} description={t("compare.emptyDescription")} />
      ) : (
        <CompareRowsTable selected={selected} />
      )}
    </div>
  );
}
