"use client";

import * as React from "react";
import { ArrowLeft, Download, Eye, FileUp, Save, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { Link, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { deleteSavedStudentFormAction, saveStudentIdentityAction } from "../actions";
import { IDENTITY_SAVEABLE_KEYS } from "../data-keys";
import type { PdfFillMissingItem, PdfFillWarning, PdfFormFieldBox, PdfFormTemplateSummary, StudentIdentityRecord } from "../types";
import { PdfMappingEditor } from "./pdf-mapping-editor";

interface SavedFormRow { id: string; form_name: string; storage_path: string; created_at: string; }
interface PreviewState { pdfBase64: string; filledCount: number; missingFields: PdfFillMissingItem[]; studentToComplete: string[]; warnings: PdfFillWarning[]; }

function PreviewResultPanel(p: { preview: PreviewState; canEdit: boolean; overrides: Record<string, string>; saveOverridesToId: boolean; onOverride: (k: string, v: string) => void; onToggleSave: (v: boolean) => void }) {
  const t = useTranslations("pdfForms.workspace");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Badge tone="success">{t("filledCountBadge", { count: p.preview.filledCount })}</Badge>
        {p.preview.missingFields.length > 0 ? <Badge tone="warning">{t("missingCountBadge", { count: p.preview.missingFields.length })}</Badge> : null}
        {p.preview.studentToComplete.length > 0 ? <Badge tone="info">{t("studentCompleteBadge", { count: p.preview.studentToComplete.length })}</Badge> : null}
      </div>
      {p.preview.missingFields.length > 0 ? (
        <div className="space-y-2 rounded-control border border-warning-border bg-warning-bg p-3">
          <p className="text-sm font-semibold text-warning-fg">{t("missingTitle")}</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{p.preview.missingFields.map((m) => <FormField key={m.fieldName} id={`ov-${m.fieldName}`} label={m.label}><Input id={`ov-${m.fieldName}`} value={p.overrides[m.dataKey] ?? ""} onChange={(e) => p.onOverride(m.dataKey, e.target.value)} placeholder={m.dataKey} /></FormField>)}</div>
          {p.canEdit ? <label className="flex items-center gap-2 text-xs text-warning-fg"><input type="checkbox" checked={p.saveOverridesToId} onChange={(e) => p.onToggleSave(e.target.checked)} /><span>{t("saveMissingToIdentity")}</span></label> : null}
        </div>
      ) : null}
      {p.preview.studentToComplete.length > 0 ? <div className="rounded-control border border-info-border bg-info-bg p-3 text-xs text-info-fg"><p className="font-semibold">{t("studentToCompleteTitle")}</p><p>{p.preview.studentToComplete.join(" · ")}</p></div> : null}
      <iframe title={t("previewFrameTitle")} src={`data:application/pdf;base64,${p.preview.pdfBase64}`} className="h-96 w-full rounded-control border border-border bg-surface-subtle" />
    </div>
  );
}

function TemplatePickerCard(p: {
  templates: PdfFormTemplateSummary[]; selectedTplId: string; uploadName: string; uploading: boolean;
  applications: Array<{ id: string; status: string; label: string }>; selectedAppId: string;
  onSelectTpl: (id: string) => void; onUploadName: (v: string) => void; onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void; onSelectApp: (id: string) => void;
}) {
  const t = useTranslations("pdfForms.workspace");
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{t("step1Title")}</CardTitle></CardHeader>
      <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <FormField id="pdf-tpl-select" label={t("chooseTemplate")}><select id="pdf-tpl-select" value={p.selectedTplId} onChange={(e) => p.onSelectTpl(e.target.value)} className="flex min-h-touch w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground"><option value="">{t("chooseTemplatePlaceholder")}</option>{p.templates.map((tpl) => <option key={tpl.id} value={tpl.id}>{tpl.name} ({tpl.formType} · {tpl.pageCount}p)</option>)}</select></FormField>
        <div className="space-y-2">
          <FormField id="pdf-tpl-name" label={t("uploadNewLabel")}><Input id="pdf-tpl-name" value={p.uploadName} onChange={(e) => p.onUploadName(e.target.value)} placeholder={t("uploadNamePh")} /></FormField>
          <label className="inline-flex min-h-touch cursor-pointer items-center gap-2 rounded-control border border-border-strong bg-surface px-3 py-2 text-sm font-medium text-foreground hover:bg-surface-subtle"><FileUp className="size-4" aria-hidden="true" /><span>{p.uploading ? t("uploading") : t("uploadPdfButton")}</span><input type="file" accept="application/pdf" className="hidden" disabled={p.uploading} onChange={p.onUpload} /></label>
        </div>
        {p.applications.length > 0 ? <FormField id="pdf-app-select" label={t("chooseApplication")}><select id="pdf-app-select" value={p.selectedAppId} onChange={(e) => p.onSelectApp(e.target.value)} className="flex min-h-touch w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground"><option value="">{t("noApplication")}</option>{p.applications.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></FormField> : null}
      </CardContent>
    </Card>
  );
}

function buildIdentityPatchFromOverrides(overrides: Record<string, string>) {
  const patch: Record<string, string> = {};
  for (const [k, v] of Object.entries(overrides)) {
    if (!IDENTITY_SAVEABLE_KEYS.has(k) || !v.trim()) continue;
    patch[k.replace("identity.", "").replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())] = v.trim();
  }
  return patch;
}

function downloadBlobResponse(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `${name}.pdf`; a.click(); URL.revokeObjectURL(url);
}

function SavedFormsListCard(p: { studentId: string; canEdit: boolean; savedForms: SavedFormRow[]; locale: AppLocale; onDeleted: () => void }) {
  const t = useTranslations("pdfForms.workspace");
  if (p.savedForms.length === 0) return null;
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{t("savedFormsTitle")}</CardTitle></CardHeader>
      <CardContent className="space-y-2">
        {p.savedForms.map((sf) => (
          <div key={sf.id} className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border bg-surface-subtle px-3 py-2 text-sm">
            <span className="font-medium text-foreground">{sf.form_name}</span>
            {p.canEdit ? <Button type="button" size="sm" variant="ghost" aria-label={t("deleteSaved")} onClick={async () => { await deleteSavedStudentFormAction({ formId: sf.id, studentId: p.studentId, storagePath: sf.storage_path, locale: p.locale }); p.onDeleted(); }}><Trash2 className="size-3.5 text-danger" aria-hidden="true" /></Button> : null}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function makeTemplateSummary(data: { template: { id: string; name: string; file_hash: string; form_type: "fillable" | "flat"; page_count: number; mapping?: PdfFormFieldBox[] } }, countryId: string, size: number): PdfFormTemplateSummary {
  return { id: data.template.id, name: data.template.name, countryId, countryCode: null, storagePath: "", fileHash: data.template.file_hash, formType: data.template.form_type, pageCount: data.template.page_count, fileSize: size, mapping: data.template.mapping ?? [], aiMappedAt: null, isActive: true, createdAt: new Date().toISOString() };
}

async function postUploadTemplate(file: File, name: string, countryId: string) {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("name", name.trim() || file.name.replace(/\.pdf$/i, ""));
  if (countryId) fd.append("countryId", countryId);
  const res = await fetch("/api/pdf-forms/upload", { method: "POST", body: fd });
  return { ok: res.ok, data: await res.json() };
}

function SelectedTemplateActions(p: { title: string; showEditor: boolean; filling: boolean; canEdit: boolean; onToggleEditor: () => void; onFill: (m: "preview" | "download" | "save") => void }) {
  const t = useTranslations("pdfForms.workspace");
  return (
    <CardHeader className="flex flex-wrap items-center justify-between gap-2">
      <CardTitle className="text-base">{p.title}</CardTitle>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={p.onToggleEditor}>{t(p.showEditor ? "hideEditor" : "editMapping")}</Button>
        <Button type="button" size="sm" variant="outline" disabled={p.filling} onClick={() => p.onFill("preview")}><Eye className="size-3.5" aria-hidden="true" /><span>{t("previewButton")}</span></Button>
        <Button type="button" size="sm" variant="outline" disabled={p.filling} onClick={() => p.onFill("download")}><Download className="size-3.5" aria-hidden="true" /><span>{t("downloadButton")}</span></Button>
        {p.canEdit ? <Button type="button" size="sm" disabled={p.filling} onClick={() => p.onFill("save")}><Save className="size-3.5" aria-hidden="true" /><span>{t("saveToFileButton")}</span></Button> : null}
      </div>
    </CardHeader>
  );
}

async function postFillRequest(payload: { studentId: string; templateId: string; applicationId: string | null; overrides: Record<string, string>; mode: "preview" | "download" | "save" }) {
  return fetch("/api/pdf-forms/fill", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
}

export function StudentFormsWorkspace(p: { student: { id: string; fullName: string; countryId: string }; canEdit: boolean; identity: StudentIdentityRecord | null; templates: PdfFormTemplateSummary[]; savedForms: SavedFormRow[]; applications: Array<{ id: string; status: string; label: string }> }) {
  const t = useTranslations("pdfForms.workspace");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [templates, setTemplates] = React.useState(p.templates);
  const [selectedTplId, setSelectedTplId] = React.useState(p.templates[0]?.id ?? "");
  const [selectedAppId, setSelectedAppId] = React.useState(p.applications[0]?.id ?? "");
  const [uploadName, setUploadName] = React.useState("");
  const [uploading, setUploading] = React.useState(false);
  const [filling, setFilling] = React.useState(false);
  const [showEditor, setShowEditor] = React.useState(false);
  const [overrides, setOverrides] = React.useState<Record<string, string>>({});
  const [saveOverridesToId, setSaveOverridesToId] = React.useState(false);
  const [preview, setPreview] = React.useState<PreviewState | null>(null);
  const selectedTpl = templates.find((tpl) => tpl.id === selectedTplId) ?? null;

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; if (!file) return;
    setUploading(true);
    const { ok, data } = await postUploadTemplate(file, uploadName, p.student.countryId);
    setUploading(false); e.target.value = "";
    if (!ok) return toast({ title: t(`uploadErrors.${data.errorKey ?? "uploadFailed"}`), tone: "danger" });
    toast({ title: t(data.reused ? "reusedTemplateToast" : "uploadedTemplateToast"), tone: "success" }); setUploadName(""); router.refresh();
    const tpl = makeTemplateSummary(data, p.student.countryId, file.size);
    setTemplates((prev) => (prev.some((x) => x.id === tpl.id) ? prev : [tpl, ...prev])); setSelectedTplId(tpl.id);
  }

  async function runFill(mode: "preview" | "download" | "save") {
    if (!selectedTpl) return;
    setFilling(true);
    const idPatch = saveOverridesToId && p.canEdit ? buildIdentityPatchFromOverrides(overrides) : {};
    if (Object.keys(idPatch).length > 0) await saveStudentIdentityAction({ studentId: p.student.id, ...idPatch, locale });
    const res = await postFillRequest({ studentId: p.student.id, templateId: selectedTpl.id, applicationId: selectedAppId || null, overrides, mode });
    setFilling(false);
    if (!res.ok) return toast({ title: t("fillError"), tone: "danger" });
    if (mode === "download") return downloadBlobResponse(await res.blob(), selectedTpl.name);
    setPreview(await res.json());
    if (mode === "save") { toast({ title: t("savedToFileToast"), tone: "success" }); router.refresh(); }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1"><Button asChild variant="ghost" size="sm"><Link href={`/students/${p.student.id}`}><ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" /><span>{t("backToStudent")}</span></Link></Button><h1 className="text-xl font-semibold text-foreground">{t("title", { name: p.student.fullName })}</h1></div>
      <TemplatePickerCard templates={templates} selectedTplId={selectedTplId} uploadName={uploadName} uploading={uploading} applications={p.applications} selectedAppId={selectedAppId} onSelectTpl={(id) => { setSelectedTplId(id); setPreview(null); }} onUploadName={setUploadName} onUpload={handleUpload} onSelectApp={setSelectedAppId} />
      {selectedTpl ? <Card><SelectedTemplateActions title={selectedTpl.name} showEditor={showEditor} filling={filling} canEdit={p.canEdit} onToggleEditor={() => setShowEditor((v) => !v)} onFill={runFill} /><CardContent className="space-y-4">{showEditor ? <PdfMappingEditor templateId={selectedTpl.id} pageCount={selectedTpl.pageCount} initialMapping={selectedTpl.mapping} onSaved={(next) => setTemplates((prev) => prev.map((x) => (x.id === selectedTpl.id ? { ...x, mapping: next } : x)))} /> : null}{preview ? <PreviewResultPanel preview={preview} canEdit={p.canEdit} overrides={overrides} saveOverridesToId={saveOverridesToId} onOverride={(k, v) => setOverrides((prev) => ({ ...prev, [k]: v }))} onToggleSave={setSaveOverridesToId} /> : null}</CardContent></Card> : null}
      <SavedFormsListCard studentId={p.student.id} canEdit={p.canEdit} savedForms={p.savedForms} locale={locale} onDeleted={() => router.refresh()} />
    </div>
  );
}
