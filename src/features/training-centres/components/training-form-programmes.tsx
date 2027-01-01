"use client";

import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { TrainingProgrammeFormInput } from "../schemas";
import type { TrainingRefOption } from "../types";

export function emptyProgramme(): TrainingProgrammeFormInput {
  return {
    name: "", diplomaName: "", studyFieldId: "", teachingLanguage: "",
    tuitionText: "", durationMonths: "", eqfLevel: "", isApprenticeship: "unknown",
    intakeMonthsText: "", applicationDeadlineText: "",
  };
}

function ProgrammeEditorRow({
  prog, idx, fields, onChange, onRemove,
}: {
  prog: TrainingProgrammeFormInput; idx: number; fields: TrainingRefOption[];
  onChange: (idx: number, patch: Partial<TrainingProgrammeFormInput>) => void; onRemove: (idx: number) => void;
}) {
  const t = useTranslations("trainingCentres.form");
  return (
    <div className="space-y-3 rounded-card border border-border bg-surface-subtle/50 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-foreground">{t("programmeLabel", { index: idx + 1 })}</p>
        <Button type="button" variant="ghost" size="sm" onClick={() => onRemove(idx)} aria-label={t("removeProgramme")}>
          <Trash2 className="size-4 text-danger" aria-hidden="true" />
        </Button>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Input required value={prog.name} onChange={(e) => onChange(idx, { name: e.target.value })} placeholder={t("progNamePlaceholder")} aria-label={t("progNamePlaceholder")} />
        <Input value={prog.diplomaName ?? ""} onChange={(e) => onChange(idx, { diplomaName: e.target.value })} placeholder={t("progDiplomaPlaceholder")} aria-label={t("progDiplomaPlaceholder")} />
        <Select value={prog.studyFieldId || "none"} onValueChange={(v) => onChange(idx, { studyFieldId: v === "none" ? "" : v })}>
          <SelectTrigger aria-label={t("progDomainLabel")}><SelectValue placeholder={t("progDomainLabel")} /></SelectTrigger>
          <SelectContent>
            <SelectItem value="none">—</SelectItem>
            {fields.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Input value={prog.teachingLanguage ?? ""} onChange={(e) => onChange(idx, { teachingLanguage: e.target.value })} placeholder={t("progLanguagePlaceholder")} aria-label={t("progLanguagePlaceholder")} />
        <Input value={prog.durationMonths ?? ""} onChange={(e) => onChange(idx, { durationMonths: e.target.value ? Number(e.target.value) : "" })} placeholder={t("progDurationPlaceholder")} aria-label={t("progDurationPlaceholder")} />
        <Input value={prog.eqfLevel ?? ""} onChange={(e) => onChange(idx, { eqfLevel: e.target.value ? Number(e.target.value) : "" })} placeholder={t("progEqfPlaceholder")} aria-label={t("progEqfPlaceholder")} />
        <Select value={prog.isApprenticeship} onValueChange={(v) => onChange(idx, { isApprenticeship: v as "yes" | "no" | "unknown" })}>
          <SelectTrigger aria-label={t("progApprenticeshipLabel")}><SelectValue placeholder={t("progApprenticeshipLabel")} /></SelectTrigger>
          <SelectContent>
            <SelectItem value="unknown">{t("unknownOption")}</SelectItem>
            <SelectItem value="yes">{t("yesOption")}</SelectItem>
            <SelectItem value="no">{t("noOption")}</SelectItem>
          </SelectContent>
        </Select>
        <Input value={prog.intakeMonthsText ?? ""} onChange={(e) => onChange(idx, { intakeMonthsText: e.target.value })} placeholder={t("progIntakePlaceholder")} aria-label={t("progIntakePlaceholder")} />
        <Input value={prog.applicationDeadlineText ?? ""} onChange={(e) => onChange(idx, { applicationDeadlineText: e.target.value })} placeholder={t("progDeadlinePlaceholder")} aria-label={t("progDeadlinePlaceholder")} />
        <div className="sm:col-span-2 lg:col-span-3">
          <Input value={prog.tuitionText ?? ""} onChange={(e) => onChange(idx, { tuitionText: e.target.value })} placeholder={t("progTuitionPlaceholder")} aria-label={t("progTuitionPlaceholder")} />
        </div>
      </div>
    </div>
  );
}

export function TrainingFormProgrammes({
  programmes, fields, onChange,
}: {
  programmes: TrainingProgrammeFormInput[]; fields: TrainingRefOption[];
  onChange: (next: TrainingProgrammeFormInput[]) => void;
}) {
  const t = useTranslations("trainingCentres.form");
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <CardTitle className="text-base">{t("programmesHeading")}</CardTitle>
        <Button type="button" variant="outline" size="sm" onClick={() => onChange([...programmes, emptyProgramme()])}>
          <Plus className="size-4" aria-hidden="true" /><span>{t("addProgramme")}</span>
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {programmes.length === 0 ? <p className="text-sm text-muted-foreground">{t("noProgrammes")}</p> : programmes.map((p, idx) => (
          <ProgrammeEditorRow
            key={p.id ?? `new-${idx}`} prog={p} idx={idx} fields={fields}
            onChange={(i, patch) => onChange(programmes.map((row, j) => (j === i ? { ...row, ...patch } : row)))}
            onRemove={(i) => onChange(programmes.filter((_, j) => j !== i))}
          />
        ))}
      </CardContent>
    </Card>
  );
}
