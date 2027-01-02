"use client";

import { AlertTriangle, Briefcase, ShieldAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import type { CascadeProgramOption, CascadeUniversityOption } from "../types";

export function isTrainingCentreRisky(centre: CascadeUniversityOption | undefined): boolean {
  return (
    centre?.kind === "training_center" &&
    (centre.studentVisa === "no" || centre.acceptsNonEu === "no")
  );
}

function VisaRiskAlert({ visaNotes, acknowledged, onAcknowledgeChange }: { visaNotes?: string | null; acknowledged: boolean; onAcknowledgeChange: (checked: boolean) => void }) {
  const t = useTranslations("applications.trainingCentre");
  return (
    <div role="alert" className="space-y-2 rounded-card border border-danger-border bg-danger-bg p-3 text-sm text-danger-fg">
      <div className="flex items-start gap-2">
        <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <div className="min-w-0 space-y-1">
          <p className="font-semibold">{t("visaRiskTitle")}</p>
          <p className="text-xs">{t("visaRiskBody")}</p>
          {visaNotes ? <p className="whitespace-pre-wrap text-xs opacity-90">{visaNotes}</p> : null}
        </div>
      </div>
      <label className="flex min-h-touch cursor-pointer items-center gap-2 rounded-control border border-danger-border bg-surface/60 px-3 py-1.5 text-xs font-medium text-foreground sm:min-h-0">
        <input type="checkbox" checked={acknowledged} onChange={(e) => onAcknowledgeChange(e.target.checked)} className="size-4 accent-danger" />
        <span>{t("acknowledgeCheckbox")}</span>
      </label>
    </div>
  );
}

export function TrainingCentreWarnings({
  centre,
  program,
  acknowledged,
  onAcknowledgeChange,
}: {
  centre: CascadeUniversityOption | undefined;
  program: CascadeProgramOption | undefined;
  acknowledged: boolean;
  onAcknowledgeChange: (checked: boolean) => void;
}) {
  const t = useTranslations("applications.trainingCentre");
  if (!centre || centre.kind !== "training_center") return null;

  const isRisky = isTrainingCentreRisky(centre);
  const isUnclear = !isRisky && (centre.studentVisa === "unclear" || centre.acceptsNonEu === "unclear");
  return (
    <div className="space-y-2.5">
      {isRisky ? <VisaRiskAlert visaNotes={centre.visaNotes} acknowledged={acknowledged} onAcknowledgeChange={onAcknowledgeChange} /> : null}
      {isUnclear ? (
        <div role="status" className="flex items-start gap-2 rounded-card border border-warning-border bg-warning-bg p-3 text-xs text-warning-fg">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{t("visaUnclearNotice")}</span>
        </div>
      ) : null}
      {program?.isApprenticeship ? (
        <div role="status" className="flex items-start gap-2 rounded-card border border-primary-border bg-primary-subtle p-3 text-xs text-foreground">
          <Briefcase className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <span>{t("apprenticeshipReminder")}</span>
        </div>
      ) : null}
    </div>
  );
}
