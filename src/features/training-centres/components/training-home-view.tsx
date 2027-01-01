"use client";

import * as React from "react";
import { ArrowRight, CheckCircle2, GitCompare, Plus, Search } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { Input } from "@/components/ui/input";
import { Link, useRouter } from "@/i18n/navigation";
import type { TrainingCountrySummary, TrainingListItem } from "../types";
import { TrainingCentreCard } from "./training-badges";

function CountrySummaryCard({ c }: { c: TrainingCountrySummary }) {
  const t = useTranslations("trainingCentres.home");
  const format = useFormatter();
  return (
    <Link href={`/training-centres/country/${c.code}`} className="block rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Card className="h-full transition-colors duration-fast hover:border-primary-border">
        <CardContent className="flex h-full flex-col justify-between gap-4 p-5">
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-2">
              <CountryLabel code={c.code} name={c.name} size="md" className="text-base font-semibold text-foreground" />
              <ArrowRight className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" aria-hidden="true" />
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge tone="neutral">{t("centresCount", { count: format.number(c.centreCount) })}</Badge>
              <Badge tone="success"><CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" /><span>{t("visaYesCount", { count: format.number(c.visaYesCount) })}</span></Badge>
            </div>
          </div>
          {c.topFields.length > 0 ? <div className="flex flex-wrap gap-1.5 border-t border-border pt-3">{c.topFields.map((f) => <Badge key={f.id} tone="info">{f.name}</Badge>)}</div> : null}
        </CardContent>
      </Card>
    </Link>
  );
}

function HomeSearchBar({ initialQuery }: { initialQuery: string }) {
  const t = useTranslations("trainingCentres");
  const router = useRouter();
  const [query, setQuery] = React.useState(initialQuery);
  return (
    <form onSubmit={(e) => { e.preventDefault(); const q = query.trim(); router.push(q ? `/training-centres?q=${encodeURIComponent(q)}` : "/training-centres"); }} className="flex flex-col gap-2 sm:flex-row">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("filters.searchPlaceholder")} aria-label={t("filters.searchLabel")} className="ps-9" />
      </div>
      <Button type="submit" variant="outline">{t("actions.search")}</Button>
      {initialQuery ? <Button type="button" variant="ghost" onClick={() => { setQuery(""); router.push("/training-centres"); }}>{t("actions.reset")}</Button> : null}
    </form>
  );
}

export function TrainingHomeView({ countries, initialQuery, searchResults, searchTotal }: {
  countries: TrainingCountrySummary[]; initialQuery: string; searchResults: TrainingListItem[]; searchTotal: number;
}) {
  const t = useTranslations("trainingCentres");
  const totalCentres = countries.reduce((sum, c) => sum + c.centreCount, 0);
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("home.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("home.subtitle", { count: totalCentres })}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm"><Link href="/training-centres/compare"><GitCompare className="size-4" aria-hidden="true" /><span>{t("actions.compare")}</span></Link></Button>
          <Button asChild size="sm"><Link href="/training-centres/new"><Plus className="size-4" aria-hidden="true" /><span>{t("actions.newCentre")}</span></Link></Button>
        </div>
      </div>
      <HomeSearchBar key={initialQuery} initialQuery={initialQuery} />
      {initialQuery ? (
        <section className="space-y-3">
          <p role="status" aria-atomic="true" className="text-sm font-medium text-muted-foreground">{t("list.resultsSummary", { count: searchTotal })}</p>
          {searchResults.length === 0 ? <Card><CardContent className="p-6 text-center text-sm text-muted-foreground">{t("list.empty")}</CardContent></Card> : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{searchResults.map((item) => <TrainingCentreCard key={item.id} item={item} showCountry />)}</div>
          )}
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">{countries.map((c) => <CountrySummaryCard key={c.countryId} c={c} />)}</div>
      )}
    </div>
  );
}
