"use client";

import * as React from "react";
import { AlertTriangle, ArrowLeft, CheckCircle2, XCircle } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { Link, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { handleUniversityReportAction } from "../admin-actions";
import type { UniversityReportItem } from "../types";

function ReportRowCard({
  report,
  busy,
  onHandle,
}: {
  report: UniversityReportItem;
  busy: boolean;
  onHandle: (id: string, status: "fixed" | "dismissed") => void;
}) {
  const t = useTranslations("universities.reports");
  const format = useFormatter();
  const tone = report.status === "fixed" ? "success" : report.status === "dismissed" ? "neutral" : "warning";

  return (
    <li>
      <Card>
        <CardContent className="flex flex-col gap-3 pt-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/universities/${report.universityId}`} className="font-semibold text-foreground hover:text-primary hover:underline">
                {report.universityName}
              </Link>
              <CountryLabel code={report.countryCode} name={report.countryName} size="sm" />
              <Badge tone={tone}>{t(`statuses.${report.status}`)}</Badge>
            </div>
            <p className="text-sm text-foreground">{report.message}</p>
            <p className="text-xs text-muted-foreground">
              {report.reportedByName} ·{" "}
              <time dateTime={report.createdAt}>
                {format.dateTime(new Date(report.createdAt), { dateStyle: "medium", timeZone: "Africa/Tunis" })}
              </time>
            </p>
          </div>
          {report.status === "open" ? (
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button type="button" size="sm" disabled={busy} onClick={() => onHandle(report.id, "fixed")}>
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                <span>{t("markFixed")}</span>
              </Button>
              <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => onHandle(report.id, "dismissed")}>
                <XCircle className="size-3.5" aria-hidden="true" />
                <span>{t("dismiss")}</span>
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </li>
  );
}

export function AdminReportsView({ reports }: { reports: UniversityReportItem[] }) {
  const t = useTranslations("universities");
  const tr = useTranslations("universities.reports");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [busyId, setBusyId] = React.useState<string | null>(null);

  async function handleStatus(reportId: string, status: "fixed" | "dismissed") {
    setBusyId(reportId);
    const res = await handleUniversityReportAction({ reportId, status, locale });
    setBusyId(null);
    if (!res.ok) return toast({ title: t(`errors.${res.errorKey ?? "actionFailed"}`), tone: "danger" });
    toast({ title: tr("updatedToast"), tone: "success" });
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <Button asChild variant="ghost" size="sm">
          <Link href="/universities">
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
            <span>{t("actions.backToExplorer")}</span>
          </Link>
        </Button>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{tr("title")}</h1>
        <p className="text-sm text-muted-foreground">{tr("subtitle")}</p>
      </div>

      {reports.length === 0 ? (
        <EmptyState
          icon={<AlertTriangle className="size-5" aria-hidden="true" />}
          title={tr("emptyTitle")}
          description={tr("emptyDescription")}
        />
      ) : (
        <ul className="space-y-3">
          {reports.map((report) => (
            <ReportRowCard
              key={report.id}
              report={report}
              busy={busyId === report.id}
              onHandle={(id, st) => void handleStatus(id, st)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
