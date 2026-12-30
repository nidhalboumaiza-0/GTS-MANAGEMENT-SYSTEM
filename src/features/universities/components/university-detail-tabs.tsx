"use client";

import { Award, FileText, FolderKanban, History, Plus } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UniversityAgencyHistoryPanel, type UniversityAgencyHistory } from "@/features/applications";
import { ExplorerScholarshipsPanel, type ScholarshipCatalogItem } from "@/features/visa-scholarships";
import type { UniversityDocTypeChoice, UniversityLevelDocRow } from "../level-docs-queries";
import type { UniversityDetail, UniversityLevelOption } from "../types";
import { LevelDetailsPanel, type LevelSectionSpec } from "./university-level-details-panel";

function buildLevelTabs(detail: UniversityDetail, allLevels: UniversityLevelOption[]): LevelSectionSpec[] {
  const byCode = new Map(allLevels.map((l) => [l.code, l.name]));
  const specs: LevelSectionSpec[] = [];
  const hasLevel = (code: string) => detail.levels.some((l) => l.code === code);
  if (hasLevel("licence") || detail.requiredDocuments.licence.length > 0 || detail.howToApply) {
    specs.push({ code: "licence", label: byCode.get("licence") ?? "Licence", howToApply: detail.howToApply, languageRequirement: detail.languageRequirement, requiredDocs: detail.requiredDocuments.licence });
  }
  if (hasLevel("master") || detail.requiredDocuments.master.length > 0) {
    specs.push({ code: "master", label: byCode.get("master") ?? "Master", howToApply: detail.howToApply, languageRequirement: detail.languageRequirement, requiredDocs: detail.requiredDocuments.master });
  }
  if (detail.offersDoctorate || hasLevel("doctorat") || detail.requiredDocuments.doctorate.length > 0) {
    specs.push({ code: "doctorat", label: byCode.get("doctorat") ?? "Doctorate", howToApply: detail.doctorateHowToApply, languageRequirement: detail.doctorateLanguageRequirement, requiredDocs: detail.requiredDocuments.doctorate });
  }
  return specs;
}

function ProgramFeeBadge({ feeAmount, feeCurrency }: { feeAmount: number | null; feeCurrency: string | null }) {
  const format = useFormatter();
  if (feeAmount === null || !feeCurrency) return null;
  const upper = feeCurrency.trim().toUpperCase();
  const decimals = upper === "TND" ? 3 : 2;
  return (
    <Badge tone="neutral">
      {format.number(feeAmount / 10 ** decimals, { style: "currency", currency: upper, minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
    </Badge>
  );
}

function ProgramsPanel({ detail, onOpenAddProgram }: { detail: UniversityDetail; onOpenAddProgram: () => void }) {
  const t = useTranslations("universities.detail");
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle>{t("programsTitle")}</CardTitle>
        <Button type="button" size="sm" variant="outline" onClick={onOpenAddProgram}><Plus className="size-4" aria-hidden="true" /><span>{t("addProgram")}</span></Button>
      </CardHeader>
      <CardContent>
        {detail.programs.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noProgramsYet")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {detail.programs.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-foreground">{p.name}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {p.levelName ? <Badge tone="neutral">{p.levelName}</Badge> : null}
                    {p.studyFieldName ? <Badge tone="info">{p.studyFieldName}</Badge> : null}
                    {p.teachingLanguage ? <Badge tone="neutral">{p.teachingLanguage}</Badge> : null}
                    <ProgramFeeBadge feeAmount={p.feeAmount} feeCurrency={p.feeCurrency} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function AgencyAndNotesTab({ detail, agencyHistory }: { detail: UniversityDetail; agencyHistory: UniversityAgencyHistory }) {
  const t = useTranslations("universities.detail");
  return (
    <TabsContent value="agency">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card><CardHeader><CardTitle>{t("staffNotesTitle")}</CardTitle></CardHeader><CardContent><p className="whitespace-pre-wrap text-sm text-foreground">{detail.notes || t("noNotesYet")}</p></CardContent></Card>
        <Card><CardHeader><CardTitle>{t("agencyHistoryTitle")}</CardTitle></CardHeader><CardContent><UniversityAgencyHistoryPanel history={agencyHistory} /></CardContent></Card>
      </div>
    </TabsContent>
  );
}

export function UniversityDetailTabs(props: {
  detail: UniversityDetail;
  allLevels: UniversityLevelOption[];
  levelDocsBundle?: { rows: UniversityLevelDocRow[]; documentTypes: UniversityDocTypeChoice[] };
  agencyHistory: UniversityAgencyHistory;
  scholarships: ScholarshipCatalogItem[];
  scholarshipPendingCounts?: Record<string, number>;
  onOpenAddProgram: () => void;
}) {
  const t = useTranslations("universities.detail");
  const tv = useTranslations("visaScholarships");
  const levelTabs = buildLevelTabs(props.detail, props.allLevels);
  const levelIdByCode = new Map(props.allLevels.map((l) => [l.code, l.id]));
  return (
    <Tabs defaultValue={levelTabs[0]?.code ?? "programs"}>
      <TabsList className="flex-wrap">
        {levelTabs.map((spec) => <TabsTrigger key={spec.code} value={spec.code}><FileText className="size-4" aria-hidden="true" /><span>{spec.label}</span></TabsTrigger>)}
        <TabsTrigger value="programs"><FolderKanban className="size-4" aria-hidden="true" /><span>{t("tabs.programs", { count: props.detail.programs.length })}</span></TabsTrigger>
        <TabsTrigger value="scholarships"><Award className="size-4" aria-hidden="true" /><span>{tv("scholarships.tabCount", { count: props.scholarships.length })}</span></TabsTrigger>
        <TabsTrigger value="agency"><History className="size-4" aria-hidden="true" /><span>{t("tabs.agencyAndNotes")}</span></TabsTrigger>
      </TabsList>
      {levelTabs.map((spec) => (
        <TabsContent key={spec.code} value={spec.code}>
          <LevelDetailsPanel spec={spec} universityId={props.detail.id} levelId={levelIdByCode.get(spec.code) ?? null} levelDocsBundle={props.levelDocsBundle} isAdmin={props.detail.isAdmin} />
        </TabsContent>
      ))}
      <TabsContent value="programs"><ProgramsPanel detail={props.detail} onOpenAddProgram={props.onOpenAddProgram} /></TabsContent>
      <TabsContent value="scholarships"><ExplorerScholarshipsPanel scholarships={props.scholarships} pendingSuggestionCounts={props.scholarshipPendingCounts} /></TabsContent>
      <AgencyAndNotesTab detail={props.detail} agencyHistory={props.agencyHistory} />
    </Tabs>
  );
}
