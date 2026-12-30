"use client";

import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { UniversityDocTypeChoice, UniversityLevelDocRow } from "../level-docs-queries";
import { UniversityLevelDocsEditor } from "./university-level-docs-editor";

export interface LevelSectionSpec {
  code: string;
  label: string;
  howToApply: string | null;
  languageRequirement: string | null;
  requiredDocs: string[];
}

function RawImportedDocsCard({ spec }: { spec: LevelSectionSpec }) {
  const t = useTranslations("universities.detail");
  const tLd = useTranslations("universities.levelDocs");
  return (
    <Card className="bg-surface-subtle">
      <CardHeader className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="text-base">{t("requiredDocuments")}</CardTitle>
          <Badge tone="warning">{tLd("importedUnverified")}</Badge>
        </div>
      </CardHeader>
      <CardContent>
        {spec.requiredDocs.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("notSpecified")}</p>
        ) : (
          <ul dir="ltr" className="list-disc space-y-1.5 ps-5 text-sm text-foreground">
            {spec.requiredDocs.map((doc, idx) => <li key={`${spec.code}-${idx}`}>{doc}</li>)}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function LevelDetailsPanel({
  spec, universityId, levelId, levelDocsBundle, isAdmin,
}: {
  spec: LevelSectionSpec;
  universityId: string;
  levelId: string | null;
  levelDocsBundle?: { rows: UniversityLevelDocRow[]; documentTypes: UniversityDocTypeChoice[] };
  isAdmin: boolean;
}) {
  const t = useTranslations("universities.detail");
  const tLd = useTranslations("universities.levelDocs");
  const levelRows = (levelDocsBundle?.rows ?? []).filter((r) => r.levelId === levelId);
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle>{t("howToApply")}</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <p dir="ltr" className="whitespace-pre-wrap text-sm text-foreground">{spec.howToApply || t("notSpecified")}</p>
          <div className="border-t border-border pt-3 md:border-s md:border-t-0 md:ps-4 md:pt-0">
            <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("languageRequirement")}</h4>
            <p dir="ltr" className="whitespace-pre-wrap text-sm text-foreground">{spec.languageRequirement || t("notSpecified")}</p>
          </div>
        </CardContent>
      </Card>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <RawImportedDocsCard spec={spec} />
        <Card>
          <CardHeader><CardTitle className="text-base">{tLd("structuredTitle")}</CardTitle></CardHeader>
          <CardContent>
            <UniversityLevelDocsEditor
              key={`${universityId}-${levelId ?? "all"}`}
              universityId={universityId} levelId={levelId} rows={levelRows}
              documentTypes={levelDocsBundle?.documentTypes ?? []} isAdmin={isAdmin}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
