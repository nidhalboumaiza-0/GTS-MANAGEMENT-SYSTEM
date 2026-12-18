"use client";

import * as React from "react";
import { ArrowLeft, CheckCircle2, FileJson, Upload } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { Link, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { runUniversityImportAction } from "../admin-actions";
import type { UniversityImportSummary } from "../importer";

function ImportPreviewCard({
  summary,
  pending,
  onApply,
}: {
  summary: UniversityImportSummary;
  pending: boolean;
  onApply: () => void;
}) {
  const t = useTranslations("universities.import");
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("previewTitle")}</CardTitle>
        <CardDescription>{t("previewSubtitle", { count: summary.totalParsed })}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Badge tone="success">{t("created", { count: summary.created })}</Badge>
          <Badge tone="info">{t("updated", { count: summary.updated })}</Badge>
          <Badge tone="neutral">{t("unchanged", { count: summary.unchanged })}</Badge>
          <Badge tone={summary.problems.length > 0 ? "danger" : "neutral"}>
            {t("problems", { count: summary.problems.length })}
          </Badge>
        </div>

        {summary.unmappedSpecialties.length > 0 ? (
          <div className="rounded-control border border-warning-border bg-warning-bg p-3 text-xs text-warning-fg">
            <p className="font-semibold">{t("unmappedTitle")}</p>
            <p className="mt-1">{summary.unmappedSpecialties.join(", ")}</p>
          </div>
        ) : null}

        <Button type="button" disabled={pending} onClick={onApply}>
          <CheckCircle2 className="size-4" aria-hidden="true" />
          <span>{pending ? t("applying") : t("confirmApply")}</span>
        </Button>
      </CardContent>
    </Card>
  );
}

function ImportUploadCard({
  fileName,
  jsonText,
  pending,
  onFileSelect,
  onPreview,
}: {
  fileName: string;
  jsonText: string;
  pending: boolean;
  onFileSelect: (file: File | null) => void;
  onPreview: () => void;
}) {
  const ti = useTranslations("universities.import");
  return (
    <Card>
      <CardContent className="space-y-4 pt-6">
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-card border-2 border-dashed border-border-strong p-6 text-center hover:bg-muted/40">
          <FileJson className="size-6 text-primary" aria-hidden="true" />
          <span className="text-sm font-medium text-foreground">{fileName || ti("chooseJson")}</span>
          <input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => onFileSelect(e.target.files?.[0] ?? null)} />
        </label>
        <Button type="button" disabled={!jsonText || pending} onClick={onPreview}>
          <Upload className="size-4" aria-hidden="true" />
          <span>{pending ? ti("previewing") : ti("previewButton")}</span>
        </Button>
      </CardContent>
    </Card>
  );
}

export function AdminImportView() {
  const t = useTranslations("universities");
  const ti = useTranslations("universities.import");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();

  const [fileName, setFileName] = React.useState("");
  const [jsonText, setJsonText] = React.useState("");
  const [summary, setSummary] = React.useState<UniversityImportSummary | null>(null);
  const [pending, setPending] = React.useState(false);

  async function handleFileSelect(file: File | null) {
    if (!file) return;
    setFileName(file.name);
    setSummary(null);
    setJsonText(await file.text());
  }

  async function runImport(dryRun: boolean) {
    if (!jsonText) return;
    setPending(true);
    const res = await runUniversityImportAction({ jsonText, sourceName: fileName, dryRun, locale });
    setPending(false);
    if (!res.ok || !res.summary) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    setSummary(res.summary);
    if (!dryRun) { toast({ title: ti("appliedToast"), tone: "success" }); router.refresh(); }
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <Button asChild variant="ghost" size="sm">
          <Link href="/universities"><ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" /><span>{t("actions.backToExplorer")}</span></Link>
        </Button>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{ti("title")}</h1>
        <p className="text-sm text-muted-foreground">{ti("subtitle")}</p>
      </div>
      <ImportUploadCard fileName={fileName} jsonText={jsonText} pending={pending} onFileSelect={(f) => void handleFileSelect(f)} onPreview={() => void runImport(true)} />
      {summary ? <ImportPreviewCard summary={summary} pending={pending} onApply={() => void runImport(false)} /> : null}
    </div>
  );
}
