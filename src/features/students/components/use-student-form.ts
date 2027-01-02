"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { useToast } from "@/components/ui/toast";
import { uploadFileToSignedUrl } from "@/features/documents";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { checkStudentDuplicatesAction, createStudentAction, updateStudentAction } from "../actions";
import { finalizeStudentPhotoAction, prepareStudentPhotoUploadAction } from "../photo-actions";
import { studentFieldsSchema } from "../schemas";
import type { DuplicateStudentMatch, StudentFormOptions } from "../types";
import type { StudentFormValues } from "./student-form-fields";

export function buildInitialStudentValues(options: StudentFormOptions, initial?: Partial<StudentFormValues>): StudentFormValues {
  const base: StudentFormValues = {
    firstName: "",
    lastName: "",
    nameAr: "",
    phone: "",
    email: "",
    applicationEmail: "",
    address: "",
    passportNumber: "",
    passportExpiry: "",
    countryId: options.defaultCountryId,
    studyPath: "university",
    levelId: options.levels[0]?.id ?? "",
    desiredStudyFieldId: "",
    registeredOn: options.todayTunis,
    assignedTo: options.currentUserId,
    note: "",
  };
  return initial ? { ...base, ...initial } : base;
}

function validateValues(values: StudentFormValues, locale: AppLocale, t: (k: string) => string) {
  const parsed = studentFieldsSchema.safeParse({ ...values, assignedTo: values.assignedTo || undefined, locale });
  if (parsed.success) return { data: parsed.data, errors: {} };
  const errors: Partial<Record<keyof StudentFormValues, string>> = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] as keyof StudentFormValues | undefined;
    if (field && !errors[field]) errors[field] = t(`errors.${issue.message}`);
  }
  return { data: null, errors };
}

async function fetchDuplicates(values: StudentFormValues, locale: AppLocale, excludeStudentId?: string) {
  const res = await checkStudentDuplicatesAction({
    excludeStudentId: excludeStudentId ?? null,
    email: values.email,
    applicationEmail: values.applicationEmail,
    phone: values.phone,
    passportNumber: values.passportNumber,
    firstName: values.firstName,
    lastName: values.lastName,
    nameAr: values.nameAr,
    locale,
  });
  return res.matches;
}

async function uploadStagedPhotoIfAny(studentId: string | undefined, file: File | null, locale: AppLocale) {
  if (!studentId || !file) return;
  const prep = await prepareStudentPhotoUploadAction({ studentId, locale });
  if (!prep.ok || !prep.signedUrl || !prep.storagePath) return;
  await uploadFileToSignedUrl({ signedUrl: prep.signedUrl, file });
  await finalizeStudentPhotoAction({ studentId, storagePath: prep.storagePath, locale });
}

async function submitStudentSave(opts: {
  studentId?: string;
  data: NonNullable<ReturnType<typeof validateValues>["data"]>;
  stagedPhoto: File | null;
  locale: AppLocale;
}) {
  if (opts.studentId) {
    return updateStudentAction({ ...opts.data, studentId: opts.studentId });
  }
  const res = await createStudentAction(opts.data);
  if (!res.errorKey && opts.stagedPhoto) {
    await uploadStagedPhotoIfAny(res.studentId, opts.stagedPhoto, opts.locale).catch(() => {});
  }
  return res;
}

function needsStudyPathConfirm(isEdit: boolean, confirmed: boolean, next: StudentFormValues["studyPath"], prev: StudentFormValues["studyPath"]) {
  return isEdit && !confirmed && next !== prev;
}

export function useStudentFormController(p: { options: StudentFormOptions; studentId?: string; initialValues?: Partial<StudentFormValues> }) {
  const t = useTranslations("students");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [values, setValues] = React.useState<StudentFormValues>(() => buildInitialStudentValues(p.options, p.initialValues));
  const [fieldErrors, setFieldErrors] = React.useState<Partial<Record<keyof StudentFormValues, string>>>({});
  const [duplicates, setDuplicates] = React.useState<DuplicateStudentMatch[]>([]);
  const [pendingDuplicateConfirm, setPendingDuplicateConfirm] = React.useState(false);
  const [pendingStudyPathConfirm, setPendingStudyPathConfirm] = React.useState(false);
  const [stagedPhoto, setStagedPhoto] = React.useState<File | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const isEdit = Boolean(p.studentId);
  const initialStudyPath = p.initialValues?.studyPath ?? "university";

  function setField<K extends keyof StudentFormValues>(key: K, val: StudentFormValues[K]) {
    setValues((prev) => ({ ...prev, [key]: val }));
    setFieldErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
    setPendingDuplicateConfirm(false);
  }

  async function runDuplicateCheck(current: StudentFormValues) {
    const matches = await fetchDuplicates(current, locale, p.studentId);
    setDuplicates(matches);
    return matches;
  }

  function finishSaveSuccess(addAnother: boolean, studentId: string | undefined) {
    toast({ title: t(isEdit ? "toasts.updatedTitle" : "toasts.createdTitle"), description: t(isEdit ? "toasts.updatedDescription" : "toasts.createdDescription", { name: `${values.firstName} ${values.lastName}`.trim() }), tone: "success" });
    if (addAnother && !isEdit) {
      setValues(buildInitialStudentValues({ ...p.options, defaultCountryId: values.countryId }));
      setStagedPhoto(null); setDuplicates([]); setPendingDuplicateConfirm(false); router.refresh();
      return;
    }
    router.push(`/students/${studentId ?? p.studentId}`); router.refresh();
  }

  async function persistStudent(addAnother: boolean, ignoreDuplicates: boolean, confirmedStudyPath = false) {
    setServerError(null);
    const checked = validateValues(values, locale, t);
    if (!checked.data) { setFieldErrors(checked.errors); return; }
    if (needsStudyPathConfirm(isEdit, confirmedStudyPath, checked.data.studyPath, initialStudyPath)) { setPendingStudyPathConfirm(true); return; }
    setPendingStudyPathConfirm(false); setSaving(true);
    if (!ignoreDuplicates && (await runDuplicateCheck(values)).length > 0) { setSaving(false); setPendingDuplicateConfirm(true); return; }
    const res = await submitStudentSave({ studentId: p.studentId, data: checked.data, stagedPhoto, locale });
    setSaving(false);
    if (res.errorKey) { setServerError(t(`errors.${res.errorKey}`)); return; }
    finishSaveSuccess(addAnother, res.studentId);
  }

  return { values, fieldErrors, duplicates, pendingDuplicateConfirm, pendingStudyPathConfirm, setPendingStudyPathConfirm, initialStudyPath, saving, serverError, isEdit, setField, setStagedPhoto, runDuplicateCheck, persistStudent };
}
