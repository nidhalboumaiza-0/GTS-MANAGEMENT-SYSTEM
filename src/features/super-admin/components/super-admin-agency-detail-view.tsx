"use client";

import { ArrowLeft, FileCheck2, GraduationCap, Plane, Smartphone } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { KpiCard } from "@/components/charts";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CountryFlag } from "@/components/ui/country-flag";
import { Link } from "@/i18n/navigation";
import type { SuperAdminAgencyDetailData } from "../types";
import { SuperAdminActivityCard } from "./super-admin-activity-card";
import { SuperAdminAgencyDetailCharts } from "./super-admin-agency-detail-charts";
import { SuperAdminFinanceCard } from "./super-admin-finance-card";

function SimpleListCard({ title, emptyText, children, isEmpty }: { title: string; emptyText: string; children: React.ReactNode; isEmpty: boolean }) {
  return (
    <Card>
      <CardHeader className="pb-3"><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent>{isEmpty ? <p className="text-sm text-muted-foreground">{emptyText}</p> : <ul className="divide-y divide-border">{children}</ul>}</CardContent>
    </Card>
  );
}

function AgencyHeader({ agency }: { agency: SuperAdminAgencyDetailData["agency"] }) {
  const t = useTranslations("superAdmin");
  const format = useFormatter();
  return (
    <div className="space-y-2">
      <Link href="/super-admin/agencies" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
        <span>{t("agencies.backToList")}</span>
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        <span className="size-5 shrink-0 rounded-full border border-border" style={{ backgroundColor: agency.primary_color }} aria-hidden="true" />
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{agency.name}</h1>
        <Badge tone={agency.onboarding_completed ? "success" : "warning"}>{t(agency.onboarding_completed ? "badges.configured" : "badges.pendingOnboarding")}</Badge>
        <Badge tone={agency.is_active ? "success" : "neutral"}>{t(agency.is_active ? "badges.active" : "badges.inactive")}</Badge>
      </div>
      <p className="text-sm text-muted-foreground">
        {`${agency.saas_name} • ${agency.slug} • ${agency.default_locale.toUpperCase()} • ${t("agencies.createdOn", { date: format.dateTime(new Date(agency.created_at), { dateStyle: "medium" }) })}`}
      </p>
    </div>
  );
}

function AgencyKpiRow({ kpis }: { kpis: SuperAdminAgencyDetailData["kpis"] }) {
  const t = useTranslations("superAdmin");
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 sm:gap-4">
      <KpiCard label={t("nav.students")} value={kpis.studentsTotal} icon={<GraduationCap className="size-4" aria-hidden="true" />} extraLine={t("agencies.completionRateValue", { rate: kpis.completionRate })} />
      <KpiCard label={t("kpis.applications")} value={kpis.applicationsTotal} icon={<FileCheck2 className="size-4" aria-hidden="true" />} toneClass="bg-success-bg text-success-fg" extraLine={t("kpis.acceptedCount", { count: kpis.acceptedApplications })} />
      <KpiCard label={t("agencies.visaAndScholarships")} value={kpis.visaFiles + kpis.scholarshipFiles} icon={<Plane className="size-4" aria-hidden="true" />} extraLine={t("agencies.visaScholarshipMeta", { visa: kpis.visaFiles, scholarships: kpis.scholarshipFiles })} />
      <KpiCard label={t("kpis.portalAccounts")} value={kpis.portalAccounts} icon={<Smartphone className="size-4" aria-hidden="true" />} toneClass="bg-info-bg text-info-fg" extraLine={t("health.uploadsBreakdown", { student: kpis.studentUploads, staff: Math.max(0, kpis.totalUploads - kpis.studentUploads) })} />
    </div>
  );
}

function StaffListItems({ rows }: { rows: SuperAdminAgencyDetailData["directors"] }) {
  const t = useTranslations("superAdmin");
  return rows.map((p) => (
    <li key={p.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
      <div className="min-w-0">
        <p className="truncate font-medium text-foreground">{p.full_name}</p>
        <p className="text-xs tabular-nums text-muted-foreground">{t("people.assignedCount", { count: p.assignedStudentsCount })}</p>
      </div>
      <Badge tone={p.is_active ? "success" : "neutral"}>{t(p.is_active ? "badges.active" : "badges.inactive")}</Badge>
    </li>
  ));
}

function AgencyStudentItems({ students }: { students: SuperAdminAgencyDetailData["students"] }) {
  const t = useTranslations("superAdmin");
  const statusLabel = (s: string) => t.has(`statuses.student.${s}`) ? t(`statuses.student.${s}`) : s;
  return students.map((s) => (
    <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
      <div className="min-w-0 space-y-0.5">
        <p className="truncate font-medium text-foreground">{`${s.first_name} ${s.last_name}`}</p>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {s.countryCode && s.countryName ? (
            <span className="inline-flex items-center gap-1"><CountryFlag code={s.countryCode} size="sm" /><span>{s.countryName}</span></span>
          ) : null}
          {s.levelName ? <span>• {s.levelName}</span> : null}
          <span>• {s.assignedToName ?? "—"}</span>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <span className="text-xs tabular-nums text-muted-foreground">{t("students.appsCount", { count: s.applicationsCount })}</span>
        <Badge tone={s.status === "completed" ? "success" : "neutral"}>{statusLabel(s.status)}</Badge>
      </div>
    </li>
  ));
}

export function SuperAdminAgencyDetailView({ detail }: { detail: SuperAdminAgencyDetailData }) {
  const t = useTranslations("superAdmin");
  return (
    <div className="space-y-6">
      <AgencyHeader agency={detail.agency} />
      <AgencyKpiRow kpis={detail.kpis} />
      <SuperAdminAgencyDetailCharts detail={detail} />
      <SuperAdminFinanceCard items={detail.financeByCurrency} />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <SimpleListCard title={`${t("nav.directors")} (${detail.directors.length})`} emptyText={t("common.empty")} isEmpty={detail.directors.length === 0}>
          <StaffListItems rows={detail.directors} />
        </SimpleListCard>
        <SimpleListCard title={`${t("nav.employees")} (${detail.employees.length})`} emptyText={t("common.empty")} isEmpty={detail.employees.length === 0}>
          <StaffListItems rows={detail.employees} />
        </SimpleListCard>
      </div>
      <SimpleListCard title={`${t("nav.students")} (${detail.students.length})`} emptyText={t("common.empty")} isEmpty={detail.students.length === 0}>
        <AgencyStudentItems students={detail.students} />
      </SimpleListCard>
      <SuperAdminActivityCard rows={detail.recentActivity} showAgency={false} />
    </div>
  );
}
