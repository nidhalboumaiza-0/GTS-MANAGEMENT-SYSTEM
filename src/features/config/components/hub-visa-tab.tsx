"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { CountryFlag } from "@/components/ui/country-flag";
import { FormField } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { AppLocale } from "@/i18n/routing";
import type { RequirementsHubData } from "../requirements-hub-types";
import { getConfigLocalizedName } from "../types";
import { VisaEditorBody } from "./hub-visa-editor";

export function HubVisaTab({ data }: { data: RequirementsHubData }) {
  const t = useTranslations("config.hub");
  const locale = useLocale() as AppLocale;
  const countriesWithVisa = data.countries.filter((c) => data.visaTypes.some((v) => v.countryId === c.id));
  const [countryId, setCountryId] = React.useState(countriesWithVisa[0]?.id ?? "");
  const countryVisas = data.visaTypes.filter((v) => v.countryId === countryId);
  const [visaId, setVisaId] = React.useState(countryVisas[0]?.id ?? "");
  const activeVisa = countryVisas.find((v) => v.id === visaId) ?? countryVisas[0];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 rounded-card border border-border bg-surface p-4 sm:grid-cols-2">
        <FormField id="visa-tab-country" label={t("countryColumn")}>
          <Select value={countryId} onValueChange={(id) => { setCountryId(id); setVisaId(data.visaTypes.find((v) => v.countryId === id)?.id ?? ""); }}>
            <SelectTrigger id="visa-tab-country"><SelectValue placeholder={t("chooseCountryPlaceholder")} /></SelectTrigger>
            <SelectContent>{countriesWithVisa.map((c) => <SelectItem key={c.id} value={c.id}><span className="inline-flex items-center gap-2"><CountryFlag code={c.code} size="sm" />{getConfigLocalizedName(c, locale)}</span></SelectItem>)}</SelectContent>
          </Select>
        </FormField>
        <FormField id="visa-tab-type" label={t("visaTypeLabel")}>
          <Select value={activeVisa?.id ?? ""} onValueChange={setVisaId}>
            <SelectTrigger id="visa-tab-type"><SelectValue placeholder={t("chooseVisaPlaceholder")} /></SelectTrigger>
            <SelectContent>{countryVisas.map((v) => <SelectItem key={v.id} value={v.id}>{v.visaName || v.visaType}</SelectItem>)}</SelectContent>
          </Select>
        </FormField>
      </div>
      {activeVisa ? <VisaEditorBody key={activeVisa.id} visa={activeVisa} data={data} locale={locale} /> : null}
    </div>
  );
}
