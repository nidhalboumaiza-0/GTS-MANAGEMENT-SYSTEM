"use client";

import { Building2, GraduationCap, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { FormField } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { CascadeProgramOption, StudentApplicationsBundle } from "../types";
import type { useNewApplicationForm } from "./use-new-application-form";

export function TargetTypeToggle({ value, onChange }: { value: "university" | "training_center"; onChange: (next: "university" | "training_center") => void }) {
  const t = useTranslations("applications.trainingCentre");
  return (
    <div className="grid grid-cols-2 gap-2" role="group" aria-label={t("targetTypeLabel")}>
      {([
        { id: "university" as const, Icon: GraduationCap },
        { id: "training_center" as const, Icon: Building2 },
      ]).map(({ id, Icon }) => {
        const active = value === id;
        return (
          <Button key={id} type="button" variant={active ? "default" : "outline"} size="sm" aria-pressed={active} onClick={() => onChange(id)}>
            <Icon className="size-4" aria-hidden="true" />
            <span>{t(id === "university" ? "typeUniversity" : "typeTrainingCenter")}</span>
          </Button>
        );
      })}
    </div>
  );
}

export function formatCentreProgramLabel(pr: CascadeProgramOption, t: (k: string, v?: Record<string, string | number>) => string): string {
  const parts = [pr.name];
  if (pr.diplomaName) parts.push(pr.diplomaName);
  if (pr.durationMonths) parts.push(t("trainingCentre.durationShort", { months: pr.durationMonths }));
  if (pr.teachingLanguage) parts.push(pr.teachingLanguage);
  if (pr.intakeMonths?.length) parts.push(pr.intakeMonths.join("/"));
  parts.push(pr.tuitionText?.trim() || t("trainingCentre.tuitionUnknown"));
  return parts.join(" · ");
}

export function CascadeFiltersRow(p: {
  bundle: StudentApplicationsBundle;
  targetType: "university" | "training_center";
  countryId: string;
  levelId: string;
  studyFieldId: string;
  onCountryChange: (id: string) => void;
  onLevelChange: (id: string) => void;
  onStudyFieldChange: (id: string) => void;
}) {
  const t = useTranslations("applications");
  const isCentre = p.targetType === "training_center";
  return (
    <div className={`grid grid-cols-1 gap-3 ${isCentre ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
      <FormField id="app-country" label={t("fields.country")}>
        <Select value={p.countryId} onValueChange={p.onCountryChange}>
          <SelectTrigger id="app-country"><SelectValue placeholder={t("form.selectCountry")} /></SelectTrigger>
          <SelectContent>{p.bundle.countries.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
        </Select>
      </FormField>
      {!isCentre ? (
        <FormField id="app-level" label={t("fields.level")}>
          <Select value={p.levelId || "all"} onValueChange={(v) => p.onLevelChange(v === "all" ? "" : v)}>
            <SelectTrigger id="app-level"><SelectValue placeholder={t("form.selectLevel")} /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("form.allLevels")}</SelectItem>
              {p.bundle.levels.map((l) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </FormField>
      ) : null}
      <FormField id="app-field" label={t("fields.studyField")}>
        <Combobox id="app-field" value={p.studyFieldId} onValueChange={p.onStudyFieldChange} options={[{ value: "", label: t("form.allFields") }, ...p.bundle.studyFields.map((f) => ({ value: f.id, label: f.name }))]} placeholder={t("form.allFields")} searchPlaceholder={t("form.searchField")} />
      </FormField>
    </div>
  );
}

export function ProgramPlatformRow({ form, bundle, onOpenProgram }: { form: ReturnType<typeof useNewApplicationForm>; bundle: StudentApplicationsBundle; onOpenProgram: () => void }) {
  const t = useTranslations("applications");
  const isCentre = form.targetType === "training_center";
  return (
    <div className={`grid grid-cols-1 gap-3 ${isCentre ? "" : "sm:grid-cols-2"}`}>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="app-program" className="text-sm font-medium text-foreground">{t("fields.program")}</label>
          {form.universityId ? (
            <Button type="button" variant="ghost" size="sm" onClick={onOpenProgram}><Plus className="size-3.5" aria-hidden="true" /><span>{t("actions.createProgramInline")}</span></Button>
          ) : null}
        </div>
        <Select value={form.programId || "none"} onValueChange={(v) => form.handleProgramChange(v === "none" ? "" : v)} disabled={!form.selectedUniversity}>
          <SelectTrigger id="app-program"><SelectValue placeholder={t("form.selectProgram")} /></SelectTrigger>
          <SelectContent><SelectItem value="none">{t("form.noProgram")}</SelectItem>{(form.selectedUniversity?.programs ?? []).map((pr) => <SelectItem key={pr.id} value={pr.id}>{isCentre ? formatCentreProgramLabel(pr, t) : pr.name}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {!isCentre ? (
        <FormField id="app-platform" label={t("fields.platform")}>
          <Select value={form.platformId || "none"} onValueChange={(v) => form.setPlatformId(v === "none" ? "" : v)}>
            <SelectTrigger id="app-platform"><SelectValue placeholder={t("form.selectPlatform")} /></SelectTrigger>
            <SelectContent><SelectItem value="none">{t("form.noPlatform")}</SelectItem>{bundle.platforms.map((pl) => <SelectItem key={pl.id} value={pl.id}>{pl.name}</SelectItem>)}</SelectContent>
          </Select>
        </FormField>
      ) : null}
    </div>
  );
}
