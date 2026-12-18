"use client";

import * as React from "react";
import { AlertTriangle, ArrowLeft, CheckCircle2, MinusCircle, XCircle } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CountryLabel } from "@/components/ui/country-flag";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { useToast } from "@/components/ui/toast";
import { useClientPagination } from "@/components/ui/use-pagination";
import { Link, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { handleUniversityReportAction } from "../admin-actions";
import type { UniversityReportItem } from "../types";

function ReportStatusBadge({ status }: { status: UniversityReportItem["status"] }) {
  const t = useTranslations("universities.reports");
  const tone = status === "fixed" ? "success" : status === "dismissed" ? "neutral" : "warning";
  const StatusIcon = status === "fixed" ? CheckCircle2 : status === "dismissed" ? MinusCircle : AlertTriangle;
  return (
    <Badge tone={tone}>
      <StatusIcon className="size-3.5" aria-hidden="true" />
      <span>{t(`statuses.${status}`)}</span>
    </Badge>
  );
}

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
              <ReportStatusBadge status={report.status} />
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

function ReportsList({
  reports,
  busyId,
  onHandle,
}: {
  reports: UniversityReportItem[];
  busyId: string | null;
  onHandle: React.ComponentProps<typeof ReportRowCard>["onHandle"];
}) {
  const { pageItems, pagination } = useClientPagination(reports, 15);
  return (
    <div className="space-y-4">
      <ul className="space-y-3">
        {pageItems.map((report) => (
          <ReportRowCard key={report.id} report={report} busy={busyId === report.id} onHandle={onHandle} />
        ))}
      </ul>
      <Pagination {...pagination} />
    </div>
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
        <ReportsList reports={reports} busyId={busyId} onHandle={(id, st) => void handleStatus(id, st)} />
      )}
    </div>
  );
}
