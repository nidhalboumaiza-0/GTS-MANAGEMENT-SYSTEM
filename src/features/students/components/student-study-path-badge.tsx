"use client";

import { Building2, GraduationCap, Layers } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type { StudentFormOptions, StudentStudyPath } from "../types";

const PATH_TONE: Record<StudentStudyPath, "neutral" | "info" | "success"> = {
  university: "neutral",
  training_center: "info",
  both: "success",
};

const STUDY_PATH_OPTIONS: Array<{ value: StudentStudyPath; Icon: typeof GraduationCap }> = [
  { value: "university", Icon: GraduationCap },
  { value: "training_center", Icon: Building2 },
  { value: "both", Icon: Layers },
];

export function StudentStudyPathBadge({ studyPath, className }: { studyPath: StudentStudyPath; className?: string }) {
  const t = useTranslations("students.studyPath");
  const Icon = studyPath === "training_center" ? Building2 : studyPath === "both" ? Layers : GraduationCap;
  return (
    <Badge tone={PATH_TONE[studyPath]} className={className}>
      <Icon className="size-3 shrink-0" aria-hidden="true" />
      <span>{t(studyPath)}</span>
    </Badge>
  );
}

export function StudyPathRadioField({
  value, options, onChange, onChangeLevel,
}: {
  value: StudentStudyPath; options: StudentFormOptions; onChange: (next: StudentStudyPath) => void; onChangeLevel: (levelId: string) => void;
}) {
  const t = useTranslations("students.studyPath");
  function selectPath(next: StudentStudyPath) {
    if (next === value) return;
    onChange(next);
    if (next === "training_center" && options.formationProLevelId) onChangeLevel(options.formationProLevelId);
    else if (value === "training_center" && options.levels[0]?.id) onChangeLevel(options.levels[0].id);
  }
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-foreground">{t("question")}</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {STUDY_PATH_OPTIONS.map(({ value: opt, Icon }) => {
          const active = value === opt;
          const cls = active ? "border-primary bg-primary-subtle font-medium text-primary" : "border-border bg-surface text-foreground hover:bg-surface-subtle";
          return (
            <label key={opt} className={`flex min-h-touch cursor-pointer items-center gap-2.5 rounded-control border px-3.5 py-2.5 text-sm transition-colors duration-fast focus-within:ring-2 focus-within:ring-ring ${cls}`}>
              <input type="radio" name="student-study-path" value={opt} checked={active} onChange={() => selectPath(opt)} className="sr-only" />
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span>{t(opt)}</span>
            </label>
          );
        })}
      </div>
      {value === "training_center" ? <p className="text-xs text-muted-foreground">{t("trainingCenterAutoLevelHint")}</p> : null}
    </fieldset>
  );
}
