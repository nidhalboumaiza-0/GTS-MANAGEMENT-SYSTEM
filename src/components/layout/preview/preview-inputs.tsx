"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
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

function TextInputsPair({
  studentName,
  onStudentNameChange,
}: {
  studentName: string;
  onStudentNameChange: (val: string) => void;
}) {
  const t = useTranslations("preview");
  return (
    <>
      <FormField
        id="preview-student-name"
        label={t("labels.studentName")}
        hint={t("labels.studentNameHint")}
        required
      >
        <Input
          id="preview-student-name"
          value={studentName}
          onChange={(e) => onStudentNameChange(e.target.value)}
          placeholder={t("labels.studentNamePlaceholder")}
        />
      </FormField>
      <FormField
        id="preview-passport-error"
        label={t("labels.passportErrorLabel")}
        error={t("labels.passportErrorMessage")}
      >
        <Input
          id="preview-passport-error"
          dir="ltr"
          placeholder={t("labels.passportPlaceholder")}
          defaultValue={t("labels.passportErrorValue")}
          hasError
        />
      </FormField>
    </>
  );
}

function LevelSelectField({
  level,
  onLevelChange,
}: {
  level: string;
  onLevelChange: (val: string) => void;
}) {
  const t = useTranslations("preview");
  return (
    <FormField id="preview-level" label={t("labels.levelLabel")}>
      <Select value={level} onValueChange={onLevelChange}>
        <SelectTrigger id="preview-level">
          <SelectValue placeholder={t("labels.levelPlaceholder")} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="licence">{t("levels.licence")}</SelectItem>
          <SelectItem value="master">{t("levels.master")}</SelectItem>
          <SelectItem value="doctorate">{t("levels.doctorate")}</SelectItem>
        </SelectContent>
      </Select>
    </FormField>
  );
}

function PickerInputsGroup({
  country,
  onCountryChange,
  level,
  onLevelChange,
  regDate,
  onRegDateChange,
}: {
  country: string;
  onCountryChange: (val: string) => void;
  level: string;
  onLevelChange: (val: string) => void;
  regDate: string;
  onRegDateChange: (val: string) => void;
}) {
  const t = useTranslations("preview");
  const countryOptions = ["fr", "es", "it", "ro", "ch"].map((code) => ({
    value: code,
    label: t(`countries.${code}`),
    icon: <CountryFlag code={code} size="sm" />,
  }));

  return (
    <>
      <FormField id="preview-country" label={t("labels.countryLabel")}>
        <Combobox
          id="preview-country"
          options={countryOptions}
          value={country}
          onValueChange={onCountryChange}
          placeholder={t("labels.countryPlaceholder")}
        />
      </FormField>
      <LevelSelectField level={level} onLevelChange={onLevelChange} />
      <FormField id="preview-reg-date" label={t("labels.registrationDate")}>
        <DatePicker id="preview-reg-date" value={regDate} onValueChange={onRegDateChange} />
      </FormField>
    </>
  );
}

export function PreviewInputsCard() {
  const t = useTranslations("preview");
  const [studentName, setStudentName] = React.useState("");
  const [country, setCountry] = React.useState("fr");
  const [level, setLevel] = React.useState("master");
  const [regDate, setRegDate] = React.useState("2026-12-17");

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("sections.inputs")}</CardTitle>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <TextInputsPair
          studentName={studentName}
          onStudentNameChange={setStudentName}
        />
        <PickerInputsGroup
          country={country}
          onCountryChange={setCountry}
          level={level}
          onLevelChange={setLevel}
          regDate={regDate}
          onRegDateChange={setRegDate}
        />
      </CardContent>
    </Card>
  );
}
