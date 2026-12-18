"use client";

import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  GitCompare,
  Layers,
  Plus,
  Star,
  Upload,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { Link } from "@/i18n/navigation";
import type { UniversityCountrySummary } from "../types";

function AdminExplorerLinks({ openReportCount }: { openReportCount: number }) {
  const t = useTranslations("universities");
  return (
    <>
      <Button asChild variant="outline" size="sm">
        <Link href="/universities/import">
          <Upload className="size-4" aria-hidden="true" />
          <span>{t("nav.import")}</span>
        </Link>
      </Button>
      <Button asChild variant="outline" size="sm">
        <Link href="/universities/reports">
          <AlertTriangle className="size-4" aria-hidden="true" />
          <span>{t("nav.reports")}</span>
          {openReportCount > 0 ? <Badge tone="warning">{openReportCount}</Badge> : null}
        </Link>
      </Button>
      <Button asChild variant="outline" size="sm">
        <Link href="/config/study-fields">
          <Layers className="size-4" aria-hidden="true" />
          <span>{t("nav.studyFields")}</span>
        </Link>
      </Button>
    </>
  );
}

function ExplorerQuickLinks({
  isAdmin,
  openReportCount,
}: {
  isAdmin: boolean;
  openReportCount: number;
}) {
  const t = useTranslations("universities");

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button asChild variant="outline" size="sm">
        <Link href="/universities/favourites"><Star className="size-4" aria-hidden="true" /><span>{t("nav.favourites")}</span></Link>
      </Button>
      <Button asChild variant="outline" size="sm">
        <Link href="/universities/compare"><GitCompare className="size-4" aria-hidden="true" /><span>{t("nav.compare")}</span></Link>
      </Button>
      <Button asChild variant="outline" size="sm">
        <Link href="/universities/fields"><BookOpen className="size-4" aria-hidden="true" /><span>{t("nav.specialties")}</span></Link>
      </Button>
      <Button asChild size="sm">
        <Link href="/universities/new"><Plus className="size-4" aria-hidden="true" /><span>{t("actions.add")}</span></Link>
      </Button>
      {isAdmin ? <AdminExplorerLinks openReportCount={openReportCount} /> : null}
    </div>
  );
}

function CountrySummaryCard({ country }: { country: UniversityCountrySummary }) {
  const t = useTranslations("universities.home");
  return (
    <Card className="flex flex-col justify-between">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-base">
            <CountryLabel code={country.code} name={country.name} size="md" />
          </CardTitle>
          <Badge tone="info">{t("univCount", { count: country.universityCount })}</Badge>
        </div>
        <p className="text-xs text-muted-foreground">
          {t("doctorateCount", { count: country.doctorateCount })}
        </p>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">{t("topFields")}</p>
          <div className="flex flex-wrap gap-1.5">
            {country.topFields.map((f) => (
              <Link key={f.id} href={`/universities/country/${country.code}?field=${f.code}`}>
                <Badge tone="neutral">
                  {f.name} ({f.count})
                </Badge>
              </Link>
            ))}
          </div>
        </div>
        <Button asChild variant="outline" className="w-full justify-between">
          <Link href={`/universities/country/${country.code}`}>
            <span>{t("browseCountry")}</span>
            <ArrowRight className="size-4 rtl:rotate-180" aria-hidden="true" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}

export function ExplorerHomeView({
  countries,
  openReportCount,
  isAdmin,
}: {
  countries: UniversityCountrySummary[];
  openReportCount: number;
  isAdmin: boolean;
}) {
  const t = useTranslations("universities.home");
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        <ExplorerQuickLinks isAdmin={isAdmin} openReportCount={openReportCount} />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {countries.map((country) => (
          <CountrySummaryCard key={country.id} country={country} />
        ))}
      </div>
    </div>
  );
}
