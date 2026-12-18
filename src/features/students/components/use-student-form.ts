"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { checkStudentDuplicatesAction, createStudentAction, updateStudentAction } from "../actions";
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

export function useStudentFormController(p: { options: StudentFormOptions; studentId?: string; initialValues?: Partial<StudentFormValues> }) {
  const t = useTranslations("students");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [values, setValues] = React.useState<StudentFormValues>(() => buildInitialStudentValues(p.options, p.initialValues));
  const [fieldErrors, setFieldErrors] = React.useState<Partial<Record<keyof StudentFormValues, string>>>({});
  const [duplicates, setDuplicates] = React.useState<DuplicateStudentMatch[]>([]);
  const [pendingDuplicateConfirm, setPendingDuplicateConfirm] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const isEdit = Boolean(p.studentId);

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

  async function persistStudent(addAnother: boolean, ignoreDuplicates: boolean) {
    setServerError(null);
    const checked = validateValues(values, locale, t);
    if (!checked.data) { setFieldErrors(checked.errors); return; }
    setSaving(true);
    if (!ignoreDuplicates && (await runDuplicateCheck(values)).length > 0) {
      setSaving(false);
      setPendingDuplicateConfirm(true);
      return;
    }
    const res = isEdit && p.studentId ? await updateStudentAction({ ...checked.data, studentId: p.studentId }) : await createStudentAction(checked.data);
    setSaving(false);
    if (res.errorKey) { setServerError(t(`errors.${res.errorKey}`)); return; }

    toast({ title: t(isEdit ? "toasts.updatedTitle" : "toasts.createdTitle"), description: t(isEdit ? "toasts.updatedDescription" : "toasts.createdDescription", { name: `${values.firstName} ${values.lastName}`.trim() }), tone: "success" });
    if (addAnother && !isEdit) {
      setValues(buildInitialStudentValues({ ...p.options, defaultCountryId: values.countryId }));
      setDuplicates([]);
      setPendingDuplicateConfirm(false);
      router.refresh();
      return;
    }
    router.push(`/students/${res.studentId ?? p.studentId}`);
    router.refresh();
  }

  return { values, fieldErrors, duplicates, pendingDuplicateConfirm, saving, serverError, isEdit, setField, runDuplicateCheck, persistStudent };
}
