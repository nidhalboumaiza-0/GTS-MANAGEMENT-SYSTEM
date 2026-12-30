"use client";

import * as React from "react";
import { GraduationCap } from "lucide-react";
import { useTranslations } from "next-intl";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface PortalSettingsState {
  enabled: boolean;
  allowFiles: boolean;
  allowPayments: boolean;
  contactText: string;
}

function PortalToggleRow({
  id,
  checked,
  label,
  hint,
  onChange,
  highlight,
}: {
  id: string;
  checked: boolean;
  label: string;
  hint: string;
  onChange: (value: boolean) => void;
  highlight?: boolean;
}) {
  return (
    <div
      className={cn(
        "space-y-1.5 rounded-control border p-3.5",
        highlight && checked
          ? "border-primary-border bg-primary-subtle/60"
          : "border-border bg-surface-subtle/60",
      )}
    >
      <label htmlFor={id} className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="size-4 shrink-0 rounded border-border accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <span>{label}</span>
      </label>
      <p className="ps-6 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

function PortalContactTextarea({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const t = useTranslations("config.settings.portal");
  return (
    <FormField id="setting-portal-contact-text" label={t("contactTextLabel")} hint={t("contactTextHint")}>
      <textarea
        id="setting-portal-contact-text"
        rows={3}
        maxLength={500}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={t("contactTextPlaceholder")}
        className="w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
    </FormField>
  );
}

export function StudentPortalSettingsSection({
  portal,
  onChange,
}: {
  portal: PortalSettingsState;
  onChange: (updater: (prev: PortalSettingsState) => PortalSettingsState) => void;
}) {
  const t = useTranslations("config.settings.portal");

  return (
    <Card data-testid="student-portal-settings-card">
      <CardHeader className="flex flex-row items-start gap-3 border-b border-border/70 pb-4">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-subtle text-primary" aria-hidden="true">
          <GraduationCap className="size-4" />
        </span>
        <div className="min-w-0 space-y-0.5">
          <CardTitle className="text-base">{t("title")}</CardTitle>
          <CardDescription>{t("description")}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 pt-5">
        <PortalToggleRow id="setting-portal-enabled" checked={portal.enabled} label={t("enabledLabel")} hint={t("enabledHint")} onChange={(enabled) => onChange((prev) => ({ ...prev, enabled }))} highlight />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <PortalToggleRow id="setting-portal-allow-files" checked={portal.allowFiles} label={t("allowFilesLabel")} hint={t("allowFilesHint")} onChange={(allowFiles) => onChange((prev) => ({ ...prev, allowFiles }))} />
          <PortalToggleRow id="setting-portal-allow-payments" checked={portal.allowPayments} label={t("allowPaymentsLabel")} hint={t("allowPaymentsHint")} onChange={(allowPayments) => onChange((prev) => ({ ...prev, allowPayments }))} />
        </div>
        <PortalContactTextarea value={portal.contactText} onChange={(contactText) => onChange((prev) => ({ ...prev, contactText }))} />
      </CardContent>
    </Card>
  );
}
