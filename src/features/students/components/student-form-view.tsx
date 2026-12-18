"use client";

import { ArrowLeft, Plus, Save } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import type { StudentFormOptions } from "../types";
import { DuplicateWarningBanner } from "./duplicate-warning-banner";
import {
  StudentContactFields,
  StudentDossierFields,
  StudentIdentityFields,
  StudentPassportFields,
  type StudentFormValues,
} from "./student-form-fields";
import { StudentPhotoControl } from "./student-photo-picker";
import { useStudentFormController } from "./use-student-form";

function StudentFormActions({ isEdit, saving, onSaveAndAdd }: { isEdit: boolean; saving: boolean; onSaveAndAdd: () => void }) {
  const t = useTranslations("students");
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
      <Button type="submit" disabled={saving}>
        <Save className="size-4" aria-hidden="true" />
        <span>{saving ? t("form.saving") : t(isEdit ? "form.saveChanges" : "form.save")}</span>
      </Button>
      {!isEdit ? (
        <Button type="button" variant="outline" disabled={saving} onClick={onSaveAndAdd}>
          <Plus className="size-4" aria-hidden="true" />
          <span>{t("form.saveAndAddAnother")}</span>
        </Button>
      ) : null}
    </div>
  );
}

function StudentFormPhotoSection(p: {
  studentId?: string;
  previewName: string;
  initialPhotoUrl: string | null;
  hasIdPhotoImage: boolean;
  onStagedFileChange: (f: File | null) => void;
}) {
  const t = useTranslations("students.photo");
  return (
    <div className="space-y-2 rounded-card border border-border bg-surface-muted/40 p-4">
      <p className="text-sm font-medium text-foreground">{t("sectionLabel")}</p>
      <StudentPhotoControl
        studentId={p.studentId}
        studentName={p.previewName}
        initialPhotoUrl={p.initialPhotoUrl}
        canEdit
        hasIdPhotoImage={p.hasIdPhotoImage}
        compact
        onStagedFileChange={p.onStagedFileChange}
      />
    </div>
  );
}

export function StudentFormView({
  options,
  studentId,
  initialValues,
  canEditRegisteredOn = true,
  initialPhotoUrl = null,
  hasIdPhotoImage = false,
}: {
  options: StudentFormOptions;
  studentId?: string;
  initialValues?: Partial<StudentFormValues>;
  canEditRegisteredOn?: boolean;
  initialPhotoUrl?: string | null;
  hasIdPhotoImage?: boolean;
}) {
  const t = useTranslations("students");
  const c = useStudentFormController({ options, studentId, initialValues });
  const previewName = `${c.values.firstName} ${c.values.lastName}`.trim() || "?";

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm">
        <Link href={studentId ? `/students/${studentId}` : "/students"}>
          <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
          <span>{t("actions.backToList")}</span>
        </Link>
      </Button>
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">{t(c.isEdit ? "form.editTitle" : "form.createTitle")}</CardTitle>
          <CardDescription>{t(c.isEdit ? "form.editSubtitle" : "form.createSubtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => { e.preventDefault(); void c.persistStudent(false, c.pendingDuplicateConfirm); }} className="space-y-6">
            <StudentFormPhotoSection studentId={studentId} previewName={previewName} initialPhotoUrl={initialPhotoUrl} hasIdPhotoImage={hasIdPhotoImage} onStagedFileChange={c.setStagedPhoto} />
            <DuplicateWarningBanner matches={c.duplicates} pendingSubmitConfirm={c.pendingDuplicateConfirm} saving={c.saving} onContinueAnyway={() => void c.persistStudent(false, true)} />
            <StudentIdentityFields values={c.values} fieldErrors={c.fieldErrors} onChange={c.setField} onDuplicateTriggerBlur={() => void c.runDuplicateCheck(c.values)} />
            <StudentContactFields values={c.values} fieldErrors={c.fieldErrors} onChange={c.setField} onDuplicateTriggerBlur={() => void c.runDuplicateCheck(c.values)} />
            <StudentPassportFields values={c.values} fieldErrors={c.fieldErrors} onChange={c.setField} onDuplicateTriggerBlur={() => void c.runDuplicateCheck(c.values)} />
            <StudentDossierFields values={c.values} options={options} isEdit={c.isEdit} canEditRegisteredOn={canEditRegisteredOn} fieldErrors={c.fieldErrors} onChange={c.setField} />
            {c.serverError ? <p role="alert" className="text-sm font-medium text-danger-fg">{c.serverError}</p> : null}
            <StudentFormActions isEdit={c.isEdit} saving={c.saving} onSaveAndAdd={() => void c.persistStudent(true, c.pendingDuplicateConfirm)} />
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
