"use client";

import * as React from "react";
import { Link2, Sparkles } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { assignEmailToStudentAction } from "../actions";
import type { EmailAiMatchCandidateClient } from "../types";

const KNOWN_REASON_KEYS = new Set([
  "same_passport",
  "same_reference",
  "same_name_and_university",
  "same_name",
]);

function CandidateRow({
  cand,
  disabled,
  onLink,
}: {
  cand: EmailAiMatchCandidateClient;
  disabled: boolean;
  onLink: (studentId: string) => void;
}) {
  const t = useTranslations("emails.aiMatch");
  const reasonLabels = cand.reasons
    .filter((r) => KNOWN_REASON_KEYS.has(r))
    .map((r) =>
      cand.universityName && r === "same_name_and_university"
        ? t(`reasons.${r}`, { university: cand.universityName })
        : t(`reasons.${r}`),
    );
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border bg-surface px-2.5 py-2">
      <div className="min-w-0 space-y-0.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm font-medium text-foreground">{cand.studentName}</span>
          <Badge tone={cand.tier === "sure" ? "success" : cand.tier === "likely" ? "info" : "neutral"}>
            {t(`tiers.${cand.tier}`)}
          </Badge>
        </div>
        {reasonLabels.length > 0 ? <p className="text-xs text-muted-foreground">{reasonLabels.join(" · ")}</p> : null}
      </div>
      <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => onLink(cand.studentId)}>
        <Link2 className="size-3.5" aria-hidden="true" />
        <span>{t("linkButton")}</span>
      </Button>
    </div>
  );
}

export function AiMatchCandidatesPanel({
  emailId,
  candidates,
}: {
  emailId: string;
  candidates?: EmailAiMatchCandidateClient[];
}) {
  const t = useTranslations("emails.aiMatch");
  const tErr = useTranslations("emails.errors");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [busyId, setBusyId] = React.useState<string | null>(null);

  if (!candidates || candidates.length === 0) return null;

  async function handleLink(studentId: string) {
    setBusyId(studentId);
    const res = await assignEmailToStudentAction({ emailId, studentId, locale });
    setBusyId(null);
    if (res.errorKey) toast({ title: tErr(res.errorKey), tone: "danger" });
    else {
      toast({ title: t("linkedSuccess"), tone: "success" });
      router.refresh();
    }
  }

  return (
    <div className="mb-3 space-y-2 rounded-control border border-border bg-surface-subtle p-3">
      <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
        <Sparkles className="size-3.5 text-primary" aria-hidden="true" />
        <span>{t("candidatesTitle")}</span>
      </div>
      <div className="space-y-1.5">
        {candidates.map((cand) => (
          <CandidateRow key={cand.studentId} cand={cand} disabled={busyId !== null} onLink={handleLink} />
        ))}
      </div>
    </div>
  );
}
