"use client";

import { useTranslations } from "next-intl";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { CountryFlag } from "@/components/ui/country-flag";
import { DatePicker } from "@/components/ui/date-picker";
import { FormField, Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { StudentFormOptions, StudentStudyPath } from "../types";
import { StudyPathRadioField } from "./student-study-path-badge";

export interface StudentFormValues {
  firstName: string;
  lastName: string;
  nameAr: string;
  phone: string;
  email: string;
  applicationEmail: string;
  address: string;
  passportNumber: string;
  passportExpiry: string;
  countryId: string;
  studyPath: StudentStudyPath;
  levelId: string;
  desiredStudyFieldId: string;
  registeredOn: string;
  assignedTo: string;
  note: string;
}

type SetFieldFn = <K extends keyof StudentFormValues>(key: K, val: StudentFormValues[K]) => void;

export function StudentIdentityFields(p: {
  values: StudentFormValues;
  fieldErrors: Partial<Record<keyof StudentFormValues, string>>;
  onChange: SetFieldFn;
  onDuplicateTriggerBlur: () => void;
}) {
  const t = useTranslations("students");
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <FormField id="student-first-name" label={t("fields.firstName")} hint={t("hints.latinName")} error={p.fieldErrors.firstName} required>
        <Input id="student-first-name" placeholder={t("placeholders.firstName")} value={p.values.firstName} hasError={Boolean(p.fieldErrors.firstName)} onChange={(e) => p.onChange("firstName", e.target.value)} onBlur={p.onDuplicateTriggerBlur} required />
      </FormField>
      <FormField id="student-last-name" label={t("fields.lastName")} hint={t("hints.latinName")} error={p.fieldErrors.lastName} required>
        <Input id="student-last-name" placeholder={t("placeholders.lastName")} value={p.values.lastName} hasError={Boolean(p.fieldErrors.lastName)} onChange={(e) => p.onChange("lastName", e.target.value)} onBlur={p.onDuplicateTriggerBlur} required />
      </FormField>
      <FormField id="student-name-ar" label={t("fields.nameAr")} error={p.fieldErrors.nameAr} className="sm:col-span-2">
        <Input id="student-name-ar" dir="rtl" placeholder={t("placeholders.nameAr")} value={p.values.nameAr} hasError={Boolean(p.fieldErrors.nameAr)} onChange={(e) => p.onChange("nameAr", e.target.value)} onBlur={p.onDuplicateTriggerBlur} />
      </FormField>
    </div>
  );
}

export function StudentContactFields(p: {
  values: StudentFormValues;
  fieldErrors: Partial<Record<keyof StudentFormValues, string>>;
  onChange: SetFieldFn;
  onDuplicateTriggerBlur: () => void;
}) {
  const t = useTranslations("students");
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <FormField id="student-phone" label={t("fields.phone")} hint={t("hints.phone")} error={p.fieldErrors.phone}>
        <Input id="student-phone" type="tel" dir="ltr" placeholder={t("placeholders.phone")} value={p.values.phone} hasError={Boolean(p.fieldErrors.phone)} onChange={(e) => p.onChange("phone", e.target.value)} onBlur={p.onDuplicateTriggerBlur} />
      </FormField>
      <FormField id="student-email" label={t("fields.email")} error={p.fieldErrors.email}>
        <Input id="student-email" type="email" dir="ltr" placeholder={t("placeholders.email")} value={p.values.email} hasError={Boolean(p.fieldErrors.email)} onChange={(e) => p.onChange("email", e.target.value)} onBlur={p.onDuplicateTriggerBlur} />
      </FormField>
      <FormField id="student-app-email" label={t("fields.applicationEmail")} hint={t("hints.applicationEmail")} error={p.fieldErrors.applicationEmail}>
        <Input id="student-app-email" type="email" dir="ltr" placeholder={t("placeholders.applicationEmail")} value={p.values.applicationEmail} hasError={Boolean(p.fieldErrors.applicationEmail)} onChange={(e) => p.onChange("applicationEmail", e.target.value)} onBlur={p.onDuplicateTriggerBlur} />
      </FormField>
      <FormField id="student-address" label={t("fields.address")} error={p.fieldErrors.address}>
        <Input id="student-address" placeholder={t("placeholders.address")} value={p.values.address} hasError={Boolean(p.fieldErrors.address)} onChange={(e) => p.onChange("address", e.target.value)} />
      </FormField>
    </div>
  );
}

export function StudentPassportFields(p: {
  values: StudentFormValues;
  fieldErrors: Partial<Record<keyof StudentFormValues, string>>;
  onChange: SetFieldFn;
  onDuplicateTriggerBlur: () => void;
}) {
  const t = useTranslations("students");
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <FormField id="student-passport" label={t("fields.passportNumber")} error={p.fieldErrors.passportNumber}>
        <Input id="student-passport" dir="ltr" placeholder={t("placeholders.passportNumber")} value={p.values.passportNumber} hasError={Boolean(p.fieldErrors.passportNumber)} onChange={(e) => p.onChange("passportNumber", e.target.value)} onBlur={p.onDuplicateTriggerBlur} />
      </FormField>
      <FormField id="student-passport-expiry" label={t("fields.passportExpiry")} error={p.fieldErrors.passportExpiry}>
        <DatePicker id="student-passport-expiry" value={p.values.passportExpiry} hasError={Boolean(p.fieldErrors.passportExpiry)} onValueChange={(v) => p.onChange("passportExpiry", v)} />
      </FormField>
    </div>
  );
}

function StudyFieldComboboxField({
  value,
  studyFields,
  error,
  onChange,
}: {
  value: string;
  studyFields: StudentFormOptions["studyFields"];
  error?: string;
  onChange: SetFieldFn;
}) {
  const t = useTranslations("students");
  const fieldOptions: ComboboxOption[] = studyFields.map((f) => ({
    value: f.id,
    label: f.name,
    keywords: `${f.name} ${f.code}`,
  }));
  return (
    <FormField id="student-study-field" label={t("fields.desiredStudyField")} error={error}>
      <Combobox
        id="student-study-field"
        clearable
        options={fieldOptions}
        value={value}
        hasError={Boolean(error)}
        onValueChange={(v) => onChange("desiredStudyFieldId", v)}
        placeholder={t("placeholders.desiredStudyField")}
      />
    </FormField>
  );
}

function DossierGrid(p: { values: StudentFormValues; options: StudentFormOptions; isEdit: boolean; canEditRegisteredOn: boolean; fieldErrors: Partial<Record<keyof StudentFormValues, string>>; onChange: SetFieldFn }) {
  const t = useTranslations("students");
  const countryOptions: ComboboxOption[] = p.options.countries.map((c) => ({
    value: c.id, label: c.name, icon: <CountryFlag code={c.code} size="sm" />, keywords: `${c.name} ${c.code}`,
  }));
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <FormField id="student-country" label={t("fields.country")} error={p.fieldErrors.countryId} required>
        <Combobox id="student-country" clearable={false} options={countryOptions} value={p.values.countryId} hasError={Boolean(p.fieldErrors.countryId)} onValueChange={(v) => p.onChange("countryId", v)} placeholder={t("placeholders.country")} />
      </FormField>
      {p.values.studyPath !== "training_center" ? (
        <FormField id="student-level" label={t("fields.level")} error={p.fieldErrors.levelId} required>
          <Select value={p.values.levelId} onValueChange={(v) => p.onChange("levelId", v)}>
            <SelectTrigger id="student-level" aria-invalid={Boolean(p.fieldErrors.levelId)}><SelectValue placeholder={t("placeholders.level")} /></SelectTrigger>
            <SelectContent>{p.options.levels.map((l) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}</SelectContent>
          </Select>
        </FormField>
      ) : null}
      <StudyFieldComboboxField value={p.values.desiredStudyFieldId} studyFields={p.options.studyFields} error={p.fieldErrors.desiredStudyFieldId} onChange={p.onChange} />
      <FormField id="student-registered-on" label={t("fields.registeredOn")} hint={p.isEdit && !p.canEditRegisteredOn ? t("hints.registeredOnLocked") : t("hints.registeredOn")} error={p.fieldErrors.registeredOn} required>
        <DatePicker id="student-registered-on" value={p.values.registeredOn} clearable={false} disabled={p.isEdit && !p.canEditRegisteredOn} hasError={Boolean(p.fieldErrors.registeredOn)} onValueChange={(v) => { if (v) p.onChange("registeredOn", v); }} />
      </FormField>
      {p.options.isAdmin ? (
        <FormField id="student-assignee" label={t("fields.assignedTo")} error={p.fieldErrors.assignedTo} required>
          <Select value={p.values.assignedTo} onValueChange={(v) => p.onChange("assignedTo", v)}>
            <SelectTrigger id="student-assignee"><SelectValue placeholder={t("placeholders.assignedTo")} /></SelectTrigger>
            <SelectContent>{p.options.staffMembers.map((s) => <SelectItem key={s.id} value={s.id}>{s.fullName}</SelectItem>)}</SelectContent>
          </Select>
        </FormField>
      ) : null}
    </div>
  );
}

export function StudentDossierFields(p: {
  values: StudentFormValues; options: StudentFormOptions; isEdit: boolean; canEditRegisteredOn: boolean;
  fieldErrors: Partial<Record<keyof StudentFormValues, string>>; onChange: SetFieldFn;
}) {
  const t = useTranslations("students");
  return (
    <div className="space-y-4">
      <StudyPathRadioField value={p.values.studyPath} options={p.options} onChange={(next) => p.onChange("studyPath", next)} onChangeLevel={(lid) => p.onChange("levelId", lid)} />
      <DossierGrid {...p} />
      <FormField id="student-note" label={t("fields.note")} error={p.fieldErrors.note}>
        <textarea id="student-note" rows={3} placeholder={t("placeholders.note")} value={p.values.note} onChange={(e) => p.onChange("note", e.target.value)} className="w-full rounded-control border border-input bg-surface px-3 py-2 text-sm text-foreground shadow-sm placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background" />
      </FormField>
    </div>
  );
}
