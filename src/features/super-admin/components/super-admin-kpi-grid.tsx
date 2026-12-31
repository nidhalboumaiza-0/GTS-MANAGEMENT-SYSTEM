"use client";

import { Building2, FileCheck2, GraduationCap, Smartphone, UserCog, Users } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { KpiCard, type KpiCardProps } from "@/components/charts";
import type { SuperAdminPlatformTotals } from "../types";

export function SuperAdminKpiGrid({
  totals,
  registrationsSparkline,
  applicationsSparkline,
}: {
  totals: SuperAdminPlatformTotals;
  registrationsSparkline: number[];
  applicationsSparkline: number[];
}) {
  const t = useTranslations("superAdmin");
  const format = useFormatter();
  const fmt = (n: number) => format.number(n);

  const cards: KpiCardProps[] = [
    { href: "/super-admin/agencies", label: t("nav.agencies"), value: totals.agencies, icon: <Building2 className="size-4" aria-hidden="true" />, extraLine: t("kpis.agenciesMeta", { active: totals.activeAgencies, pending: totals.pendingOnboardingAgencies }) },
    { href: "/super-admin/directors", label: t("nav.directors"), value: totals.directors, icon: <UserCog className="size-4" aria-hidden="true" />, extraLine: t("kpis.activeCount", { count: totals.activeDirectors }) },
    { href: "/super-admin/employees", label: t("nav.employees"), value: totals.employees, icon: <Users className="size-4" aria-hidden="true" />, extraLine: t("kpis.activeCount", { count: totals.activeEmployees }) },
    { href: "/super-admin/students", label: t("nav.students"), value: totals.students, sparkline: registrationsSparkline, icon: <GraduationCap className="size-4" aria-hidden="true" />, extraLine: t("kpis.studentsMeta", { open: totals.openStudents, completed: totals.completedStudents }) },
    { label: t("kpis.applications"), value: totals.applications, sparkline: applicationsSparkline, icon: <FileCheck2 className="size-4" aria-hidden="true" />, toneClass: "bg-success-bg text-success-fg", extraLine: t("kpis.applicationsMeta", { accepted: totals.acceptedApplications, visa: totals.visaFiles }) },
    { label: t("kpis.portalAccounts"), value: totals.portalAccounts, icon: <Smartphone className="size-4" aria-hidden="true" />, toneClass: "bg-info-bg text-info-fg", extraLine: t("kpis.portalMeta", { active: totals.activePortalAccounts, scholarships: totals.scholarshipFiles }) },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 sm:gap-4">
      {cards.map((card, idx) => (
        <KpiCard key={card.label} {...card} formatter={fmt} staggerIndex={idx} />
      ))}
    </div>
  );
}
