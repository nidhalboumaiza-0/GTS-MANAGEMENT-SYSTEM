"use client";

import * as React from "react";
import { Copy, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField, Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SUPPORTED_CURRENCIES } from "../currency";
import type { StudentApplicationsBundle, SupportedCurrency } from "../types";
import { ApplicationPreviewCard } from "./application-preview-card";
import { ApplicationDocumentsCheckboxGrid } from "./edit-application-docs-dialog";
import { InlineCreateProgramDialog } from "./inline-program-dialog";
import { InlineCreateUniversityDialog } from "./inline-university-dialog";
import { useNewApplicationForm } from "./use-new-application-form";

function FormStepSection({ step, title, description, children }: { step: number; title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-card border border-border bg-surface-subtle/40 p-3.5 sm:p-4">
      <div className="flex items-start gap-2.5 border-b border-border pb-2.5">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-subtle text-xs font-semibold tabular-nums text-primary">{step}</span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function DocumentsChecklistSection(p: {
  documentOptions: StudentApplicationsBundle["documentOptions"];
  selectedIds: string[];
  hasPreviousApplication: boolean;
  onToggle: (id: string) => void;
  onCopyPrevious: () => void;
}) {
  const t = useTranslations("applications");
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-foreground">{t("fields.documentsSent", { count: p.selectedIds.length })}</span>
        {p.hasPreviousApplication ? (
          <Button type="button" variant="outline" size="sm" onClick={p.onCopyPrevious}>
            <Copy className="size-3.5" aria-hidden="true" />
            <span>{t("actions.sameAsPrevious")}</span>
          </Button>
        ) : null}
      </div>
      <ApplicationDocumentsCheckboxGrid documentOptions={p.documentOptions} selectedIds={p.selectedIds} onToggle={p.onToggle} />
    </div>
  );
}

function CascadeFiltersRow(p: {
  bundle: StudentApplicationsBundle;
  countryId: string;
  levelId: string;
  studyFieldId: string;
  onCountryChange: (id: string) => void;
  onLevelChange: (id: string) => void;
  onStudyFieldChange: (id: string) => void;
}) {
  const t = useTranslations("applications");
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <FormField id="app-country" label={t("fields.country")}>
        <Select value={p.countryId} onValueChange={p.onCountryChange}>
          <SelectTrigger id="app-country"><SelectValue placeholder={t("form.selectCountry")} /></SelectTrigger>
          <SelectContent>{p.bundle.countries.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
        </Select>
      </FormField>
      <FormField id="app-level" label={t("fields.level")}>
        <Select value={p.levelId || "all"} onValueChange={(v) => p.onLevelChange(v === "all" ? "" : v)}>
          <SelectTrigger id="app-level"><SelectValue placeholder={t("form.selectLevel")} /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("form.allLevels")}</SelectItem>
            {p.bundle.levels.map((l) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </FormField>
      <FormField id="app-field" label={t("fields.studyField")}>
        <Combobox id="app-field" value={p.studyFieldId} onValueChange={p.onStudyFieldChange} options={[{ value: "", label: t("form.allFields") }, ...p.bundle.studyFields.map((f) => ({ value: f.id, label: f.name }))]} placeholder={t("form.allFields")} searchPlaceholder={t("form.searchField")} />
      </FormField>
    </div>
  );
}

function ProgramPlatformRow({ form, bundle, onOpenProgram }: { form: ReturnType<typeof useNewApplicationForm>; bundle: StudentApplicationsBundle; onOpenProgram: () => void }) {
  const t = useTranslations("applications");
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="app-program" className="text-sm font-medium text-foreground">{t("fields.program")}</label>
          {form.universityId ? (
            <Button type="button" variant="ghost" size="sm" onClick={onOpenProgram}><Plus className="size-3.5" aria-hidden="true" /><span>{t("actions.createProgramInline")}</span></Button>
          ) : null}
        </div>
        <Select value={form.programId || "none"} onValueChange={(v) => form.handleProgramChange(v === "none" ? "" : v)} disabled={!form.selectedUniversity}>
          <SelectTrigger id="app-program"><SelectValue placeholder={t("form.selectProgram")} /></SelectTrigger>
          <SelectContent><SelectItem value="none">{t("form.noProgram")}</SelectItem>{(form.selectedUniversity?.programs ?? []).map((pr) => <SelectItem key={pr.id} value={pr.id}>{pr.name}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <FormField id="app-platform" label={t("fields.platform")}>
        <Select value={form.platformId || "none"} onValueChange={(v) => form.setPlatformId(v === "none" ? "" : v)}>
          <SelectTrigger id="app-platform"><SelectValue placeholder={t("form.selectPlatform")} /></SelectTrigger>
          <SelectContent><SelectItem value="none">{t("form.noPlatform")}</SelectItem>{bundle.platforms.map((pl) => <SelectItem key={pl.id} value={pl.id}>{pl.name}</SelectItem>)}</SelectContent>
        </Select>
      </FormField>
    </div>
  );
}

function DateAndFeeRow({ form }: { form: ReturnType<typeof useNewApplicationForm> }) {
  const t = useTranslations("applications");
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <FormField id="app-date" label={t("fields.appliedOn")}><DatePicker id="app-date" value={form.appliedOn} onValueChange={form.setAppliedOn} clearable={false} /></FormField>
      <div className="space-y-2 rounded-control border border-border bg-muted/20 p-3">
        <label className="inline-flex min-h-touch cursor-pointer items-center gap-2 text-sm text-foreground sm:min-h-0">
          <input type="checkbox" checked={form.isFree} onChange={(e) => form.setIsFree(e.target.checked)} className="size-4 accent-primary" /><span>{t("fields.isFree")}</span>
        </label>
        {!form.isFree ? (
          <div className="grid grid-cols-2 gap-2">
            <Input aria-label={t("fields.expectedFee")} dir="ltr" value={form.amountText} onChange={(e) => form.setAmountText(e.target.value)} placeholder="50.00" />
            <Select value={form.currency} onValueChange={(v) => form.setCurrency(v as SupportedCurrency)}><SelectTrigger aria-label={t("fields.currency")}><SelectValue placeholder={t("fields.currency")} /></SelectTrigger><SelectContent>{SUPPORTED_CURRENCIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ProgramPlatformAndFeeFields({ form, bundle, onOpenProgram }: { form: ReturnType<typeof useNewApplicationForm>; bundle: StudentApplicationsBundle; onOpenProgram: () => void }) {
  return (
    <>
      <ProgramPlatformRow form={form} bundle={bundle} onOpenProgram={onOpenProgram} />
      <DateAndFeeRow form={form} />
    </>
  );
}

function NewApplicationFormBody(p: {
  onClose: () => void;
  studentId: string;
  studentCountryId: string;
  studentLevelId: string;
  studentDesiredFieldId: string | null;
  bundle: StudentApplicationsBundle;
  preselectedUniversityId?: string | null;
}) {
  const t = useTranslations("applications");
  const tCommon = useTranslations("common");
  const [inlineDialog, setInlineDialog] = React.useState<"university" | "program" | null>(null);
  const form = useNewApplicationForm(p);
  const univOptions = form.filteredUniversities.map((u) => ({ value: u.id, label: u.city ? `${u.name} (${u.city})` : u.name }));

  return (
    <>
      <form onSubmit={(e) => void form.handleSubmit(e)} className="mt-3 flex min-h-0 flex-1 flex-col">
        <div className="-mx-1 flex-1 space-y-4 overflow-y-auto px-1 pb-4">
          <FormStepSection step={1} title={t("form.steps.step1Title")} description={t("form.steps.step1Desc")}>
            <CascadeFiltersRow bundle={p.bundle} countryId={form.countryId} levelId={form.levelId} studyFieldId={form.studyFieldId} onCountryChange={(v) => void form.handleCountryChange(v)} onLevelChange={form.handleLevelChange} onStudyFieldChange={form.handleStudyFieldChange} />
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="app-university" className="text-sm font-medium text-foreground">{t("fields.university")}</label>
                <Button type="button" variant="ghost" size="sm" onClick={() => setInlineDialog("university")}>
                  <Plus className="size-3.5" aria-hidden="true" /><span>{t("actions.createUniversityInline")}</span>
                </Button>
              </div>
              <Combobox id="app-university" value={form.universityId} onValueChange={form.handleUniversityChange} options={univOptions} disabled={form.loadingCountry} placeholder={form.loadingCountry ? tCommon("loading") : t("form.selectUniversity", { count: univOptions.length })} searchPlaceholder={t("form.searchUniversity")} emptyText={t("form.noMatchingUniversity")} />
            </div>
            <ApplicationPreviewCard university={form.selectedUniversity} levelCode={form.selectedLevelCode} />
          </FormStepSection>
          <FormStepSection step={2} title={t("form.steps.step2Title")} description={t("form.steps.step2Desc")}>
            <ProgramPlatformAndFeeFields form={form} bundle={p.bundle} onOpenProgram={() => setInlineDialog("program")} />
          </FormStepSection>
          <FormStepSection step={3} title={t("form.steps.step3Title")} description={t("form.steps.step3Desc")}>
            <DocumentsChecklistSection documentOptions={p.bundle.documentOptions} selectedIds={form.documentTypeIds} hasPreviousApplication={p.bundle.applications.length > 0} onToggle={(id) => form.setDocumentTypeIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))} onCopyPrevious={form.copyFromPreviousApplication} />
            <FormField id="app-note" label={t("fields.note")}><Input id="app-note" value={form.note} onChange={(e) => form.setNote(e.target.value)} placeholder={t("form.notePlaceholder")} /></FormField>
          </FormStepSection>
        </div>
        <DialogFooter className="shrink-0 border-t border-border bg-surface pt-3.5">
          <Button type="button" variant="outline" onClick={p.onClose}>{tCommon("cancel")}</Button>
          <Button type="submit" disabled={form.submitting || !form.universityId}>{form.submitting ? tCommon("loading") : t("form.submit")}</Button>
        </DialogFooter>
      </form>
      <InlineCreateUniversityDialog open={inlineDialog === "university"} onOpenChange={(o) => setInlineDialog(o ? "university" : null)} countries={p.bundle.countries} defaultCountryId={form.countryId} defaultLevelId={form.levelId} defaultStudyFieldId={form.studyFieldId} onCreated={form.handleInlineUniversityCreated} />
      {form.universityId ? <InlineCreateProgramDialog open={inlineDialog === "program"} onOpenChange={(o) => setInlineDialog(o ? "program" : null)} universityId={form.universityId} levels={p.bundle.levels} studyFields={p.bundle.studyFields} defaultLevelId={form.levelId} defaultStudyFieldId={form.studyFieldId} defaultCountryCode={form.selectedCountryCode} onCreated={form.handleInlineProgramCreated} /> : null}
    </>
  );
}

export function NewApplicationDialog(props: {
  open: boolean; onOpenChange: (o: boolean) => void; studentId: string;
  studentCountryId: string; studentLevelId: string; studentDesiredFieldId: string | null;
  bundle: StudentApplicationsBundle; preselectedUniversityId?: string | null;
}) {
  const t = useTranslations("applications.form");
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="flex max-h-dvh flex-col overflow-hidden sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        {props.open ? (
          <NewApplicationFormBody
            key={`${props.studentId}-${props.preselectedUniversityId ?? "none"}`}
            onClose={() => props.onOpenChange(false)}
            studentId={props.studentId}
            studentCountryId={props.studentCountryId}
            studentLevelId={props.studentLevelId}
            studentDesiredFieldId={props.studentDesiredFieldId}
            bundle={props.bundle}
            preselectedUniversityId={props.preselectedUniversityId}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
