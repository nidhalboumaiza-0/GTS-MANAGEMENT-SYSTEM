"use client";

import { Award, Building2, Stamp } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ExplorerScholarshipsPanel,
  type ScholarshipCatalogItem,
} from "@/features/visa-scholarships";
import { Link } from "@/i18n/navigation";
import type { CountryExplorerResult, UniversityListFilters } from "../types";
import { CountryExplorerView } from "./country-explorer-view";

export function CountryExplorerWithScholarships({
  data,
  filters,
  scholarships,
  scholarshipPendingCounts,
  initialTab,
}: {
  data: CountryExplorerResult;
  filters: UniversityListFilters;
  scholarships: ScholarshipCatalogItem[];
  scholarshipPendingCounts?: Record<string, number>;
  initialTab: "universities" | "scholarships";
}) {
  const t = useTranslations("universities");
  const tv = useTranslations("visaScholarships");

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button asChild variant="outline" size="sm">
          <Link href={`/universities/country/${data.country.code}/visa`}>
            <Stamp className="size-4" aria-hidden="true" />
            <span>{tv("visaGuide.countryButton")}</span>
          </Link>
        </Button>
      </div>
      <Tabs defaultValue={initialTab}>
        <TabsList>
          <TabsTrigger value="universities">
            <Building2 className="size-4" aria-hidden="true" />
            <span>{t("country.universitiesTab", { count: data.totalCount })}</span>
          </TabsTrigger>
          <TabsTrigger value="scholarships">
            <Award className="size-4" aria-hidden="true" />
            <span>{tv("scholarships.tabCount", { count: scholarships.length })}</span>
          </TabsTrigger>
        </TabsList>
        <TabsContent value="universities">
          <CountryExplorerView data={data} filters={filters} />
        </TabsContent>
        <TabsContent value="scholarships">
          <ExplorerScholarshipsPanel scholarships={scholarships} pendingSuggestionCounts={scholarshipPendingCounts} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
