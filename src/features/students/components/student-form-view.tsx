"use client";

import { ArrowLeft, BookOpen, FolderKanban, Mail, Plus, Save, User } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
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

function FormSectionCard(p: {
  step: number;
  icon: React.ReactNode;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start gap-3 border-b border-border/70 pb-4">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-subtle text-primary" aria-hidden="true">
          {p.icon}
        </span>
        <div className="min-w-0 space-y-0.5">
          <CardTitle className="flex items-center gap-2 text-base">
            <span className="inline-flex size-5 items-center justify-center rounded-full bg-surface-subtle text-xs font-semibold tabular-nums text-muted-foreground" aria-hidden="true">
              {p.step}
            </span>
            <span>{p.title}</span>
          </CardTitle>
          <CardDescription>{p.description}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="pt-5">{p.children}</CardContent>
    </Card>
  );
}

function StudentFormActions({ isEdit, saving, onSaveAndAdd }: { isEdit: boolean; saving: boolean; onSaveAndAdd: () => void }) {
  const t = useTranslations("students");
  return (
    <div className="flex flex-wrap items-center gap-3 pt-2">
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
    <div className="space-y-2 rounded-control border border-border bg-surface-subtle/50 p-3.5">
      <p className="text-xs font-medium text-muted-foreground">{t("sectionLabel")}</p>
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

function StudentFormSections(p: {
  c: ReturnType<typeof useStudentFormController>;
  options: StudentFormOptions;
  studentId?: string;
  canEditRegisteredOn: boolean;
  initialPhotoUrl: string | null;
  hasIdPhotoImage: boolean;
}) {
  const t = useTranslations("students");
  const { c } = p;
  const previewName = `${c.values.firstName} ${c.values.lastName}`.trim();
  return (
    <>
      <DuplicateWarningBanner matches={c.duplicates} pendingSubmitConfirm={c.pendingDuplicateConfirm} saving={c.saving} onContinueAnyway={() => void c.persistStudent(false, true)} />
      <FormSectionCard step={1} icon={<User className="size-4" />} title={t("form.sections.identityTitle")} description={t("form.sections.identityDesc")}>
        <div className="space-y-5">
          <StudentFormPhotoSection studentId={p.studentId} previewName={previewName} initialPhotoUrl={p.initialPhotoUrl} hasIdPhotoImage={p.hasIdPhotoImage} onStagedFileChange={c.setStagedPhoto} />
          <StudentIdentityFields values={c.values} fieldErrors={c.fieldErrors} onChange={c.setField} onDuplicateTriggerBlur={() => void c.runDuplicateCheck(c.values)} />
        </div>
      </FormSectionCard>
      <FormSectionCard step={2} icon={<Mail className="size-4" />} title={t("form.sections.contactTitle")} description={t("form.sections.contactDesc")}>
        <StudentContactFields values={c.values} fieldErrors={c.fieldErrors} onChange={c.setField} onDuplicateTriggerBlur={() => void c.runDuplicateCheck(c.values)} />
      </FormSectionCard>
      <FormSectionCard step={3} icon={<BookOpen className="size-4" />} title={t("form.sections.passportTitle")} description={t("form.sections.passportDesc")}>
        <StudentPassportFields values={c.values} fieldErrors={c.fieldErrors} onChange={c.setField} onDuplicateTriggerBlur={() => void c.runDuplicateCheck(c.values)} />
      </FormSectionCard>
      <FormSectionCard step={4} icon={<FolderKanban className="size-4" />} title={t("form.sections.dossierTitle")} description={t("form.sections.dossierDesc")}>
        <StudentDossierFields values={c.values} options={p.options} isEdit={c.isEdit} canEditRegisteredOn={p.canEditRegisteredOn} fieldErrors={c.fieldErrors} onChange={c.setField} />
      </FormSectionCard>
    </>
  );
}

export function StudentFormView({
  options, studentId, initialValues, canEditRegisteredOn = true, initialPhotoUrl = null, hasIdPhotoImage = false,
}: {
  options: StudentFormOptions; studentId?: string; initialValues?: Partial<StudentFormValues>;
  canEditRegisteredOn?: boolean; initialPhotoUrl?: string | null; hasIdPhotoImage?: boolean;
}) {
  const t = useTranslations("students");
  const c = useStudentFormController({ options, studentId, initialValues });

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="space-y-2">
        <Button asChild variant="ghost" size="sm" className="-ms-2">
          <Link href={studentId ? `/students/${studentId}` : "/students"}>
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
            <span>{t("actions.backToList")}</span>
          </Link>
        </Button>
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t(c.isEdit ? "form.editTitle" : "form.createTitle")}</h1>
          <p className="text-sm text-muted-foreground">{t(c.isEdit ? "form.editSubtitle" : "form.createSubtitle")}</p>
        </div>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); void c.persistStudent(false, c.pendingDuplicateConfirm); }} className="space-y-5">
        <StudentFormSections c={c} options={options} studentId={studentId} canEditRegisteredOn={canEditRegisteredOn} initialPhotoUrl={initialPhotoUrl} hasIdPhotoImage={hasIdPhotoImage} />
        {c.serverError ? <p role="alert" className="text-sm font-medium text-danger-fg">{c.serverError}</p> : null}
        <StudentFormActions isEdit={c.isEdit} saving={c.saving} onSaveAndAdd={() => void c.persistStudent(true, c.pendingDuplicateConfirm)} />
      </form>
      <ConfirmDialog
        open={c.pendingStudyPathConfirm}
        onOpenChange={c.setPendingStudyPathConfirm}
        title={t("studyPath.changeConfirmTitle")}
        description={t("studyPath.changeConfirmBody", {
          from: t(`studyPath.${c.initialStudyPath}`),
          to: t(`studyPath.${c.values.studyPath}`),
        })}
        confirmLabel={t("studyPath.changeConfirmAction")}
        pending={c.saving}
        onConfirm={() => void c.persistStudent(false, c.pendingDuplicateConfirm, true)}
      />
    </div>
  );
}
