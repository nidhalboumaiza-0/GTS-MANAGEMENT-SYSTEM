"use client";

import * as React from "react";
import { Eye, FileText, Pencil, Plus, Power } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { saveReplyTemplateAction, toggleReplyTemplateActiveAction } from "../actions";
import { REPLY_TEMPLATE_CATEGORIES, REPLY_TEMPLATE_LANGUAGES, type ReplyTemplateItem } from "../types";

function TemplateForm({
  editing,
  onDone,
}: {
  editing: ReplyTemplateItem | null;
  onDone: () => void;
}) {
  const t = useTranslations("assistant.templates");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [name, setName] = React.useState(editing?.name ?? "");
  const [language, setLanguage] = React.useState<string>(editing?.language ?? "fr");
  const [category, setCategory] = React.useState(editing?.category ?? "general");
  const [subject, setSubject] = React.useState(editing?.subject ?? "");
  const [body, setBody] = React.useState(editing?.body ?? "");
  const [busy, setBusy] = React.useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await saveReplyTemplateAction({ id: editing?.id, name, language, category, subject, body, locale });
    setBusy(false);
    if (res.errorKey) toast({ title: t(`errors.${res.errorKey}`), tone: "danger" });
    else { toast({ title: t("savedToast"), tone: "success" }); router.refresh(); onDone(); }
  }

  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{editing ? t("editTitle") : t("createTitle")}</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <FormField id="tpl-name" label={t("nameLabel")}><Input id="tpl-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("namePlaceholder")} required /></FormField>
            <FormField id="tpl-lang" label={t("languageLabel")}><select id="tpl-lang" value={language} onChange={(e) => setLanguage(e.target.value)} className="flex min-h-touch w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground">{REPLY_TEMPLATE_LANGUAGES.map((l) => <option key={l} value={l}>{l.toUpperCase()}</option>)}</select></FormField>
            <FormField id="tpl-cat" label={t("categoryLabel")}><select id="tpl-cat" value={category} onChange={(e) => setCategory(e.target.value)} className="flex min-h-touch w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground">{REPLY_TEMPLATE_CATEGORIES.map((c) => <option key={c} value={c}>{t(`categories.${c}`)}</option>)}</select></FormField>
          </div>
          <FormField id="tpl-subject" label={t("subjectLabel")}><Input id="tpl-subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={t("subjectPlaceholder")} /></FormField>
          <FormField id="tpl-body" label={t("bodyLabel")}><textarea id="tpl-body" value={body} onChange={(e) => setBody(e.target.value)} placeholder={t("bodyPlaceholder")} rows={5} required className="w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground" /></FormField>
          <div className="flex gap-2"><Button type="submit" disabled={busy}>{t("saveButton")}</Button><Button type="button" variant="ghost" onClick={onDone}>{t("cancelButton")}</Button></div>
        </form>
      </CardContent>
    </Card>
  );
}

function TemplateCard({
  tpl,
  onEdit,
  onToggle,
}: {
  tpl: ReplyTemplateItem;
  onEdit: (t: ReplyTemplateItem) => void;
  onToggle: (t: ReplyTemplateItem) => void;
}) {
  const t = useTranslations("assistant.templates");
  const [preview, setPreview] = React.useState(false);
  return (
    <Card className={!tpl.isActive ? "opacity-75" : undefined}>
      <CardHeader className="flex flex-wrap items-start justify-between gap-2 pb-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <CardTitle className="text-base">{tpl.name}</CardTitle>
            <Badge tone="neutral">{tpl.language.toUpperCase()}</Badge>
            <Badge tone="info">{t(`categories.${tpl.category}`)}</Badge>
            <Badge tone={tpl.isActive ? "success" : "neutral"}>{t(tpl.isActive ? "activeBadge" : "inactiveBadge")}</Badge>
          </div>
          {tpl.subject ? <p className="text-xs text-muted-foreground">{tpl.subject}</p> : null}
        </div>
        <div className="flex items-center gap-1.5">
          <Button type="button" size="sm" variant="ghost" onClick={() => setPreview((v) => !v)}><Eye className="size-3.5" aria-hidden="true" /><span>{t("previewButton")}</span></Button>
          <Button type="button" size="sm" variant="outline" onClick={() => onEdit(tpl)}><Pencil className="size-3.5" aria-hidden="true" /><span>{t("editButton")}</span></Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => onToggle(tpl)}><Power className="size-3.5" aria-hidden="true" /><span>{t(tpl.isActive ? "deactivateButton" : "activateButton")}</span></Button>
        </div>
      </CardHeader>
      {preview ? <CardContent><pre dir="auto" className="whitespace-pre-wrap rounded-control border border-border bg-surface-subtle p-3 text-xs text-foreground">{tpl.body}</pre></CardContent> : null}
    </Card>
  );
}

export function ReplyTemplatesView({ templates }: { templates: ReplyTemplateItem[] }) {
  const t = useTranslations("assistant.templates");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [langFilter, setLangFilter] = React.useState("");
  const [catFilter, setCatFilter] = React.useState("");
  const [showForm, setShowForm] = React.useState(false);
  const [editing, setEditing] = React.useState<ReplyTemplateItem | null>(null);

  const visible = templates.filter(
    (tpl) => (!langFilter || tpl.language === langFilter) && (!catFilter || tpl.category === catFilter),
  );

  async function handleToggle(tpl: ReplyTemplateItem) {
    const res = await toggleReplyTemplateActiveAction({ id: tpl.id, isActive: !tpl.isActive, locale });
    if (res.errorKey) toast({ title: t(`errors.${res.errorKey}`), tone: "danger" });
    else { toast({ title: t("savedToast"), tone: "success" }); router.refresh(); }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("description")}</p>
        </div>
        <Button type="button" onClick={() => { setEditing(null); setShowForm(true); }}>
          <Plus className="size-4" aria-hidden="true" /><span>{t("newButton")}</span>
        </Button>
      </div>
      <div className="flex flex-wrap gap-3">
        <select aria-label={t("languageLabel")} value={langFilter} onChange={(e) => setLangFilter(e.target.value)} className="min-h-touch rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground">
          <option value="">{t("allLanguages")}</option>
          {REPLY_TEMPLATE_LANGUAGES.map((l) => <option key={l} value={l}>{l.toUpperCase()}</option>)}
        </select>
        <select aria-label={t("categoryLabel")} value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="min-h-touch rounded-control border border-border-strong bg-surface px-3 py-2 text-sm text-foreground">
          <option value="">{t("allCategories")}</option>
          {REPLY_TEMPLATE_CATEGORIES.map((c) => <option key={c} value={c}>{t(`categories.${c}`)}</option>)}
        </select>
      </div>
      {showForm ? <TemplateForm editing={editing} onDone={() => { setShowForm(false); setEditing(null); }} /> : null}
      {visible.length === 0 ? (
        <EmptyState icon={<FileText className="size-5" aria-hidden="true" />} title={t("emptyTitle")} description={t("emptyDesc")} />
      ) : (
        <div className="space-y-3">{visible.map((tpl) => <TemplateCard key={tpl.id} tpl={tpl} onEdit={(x) => { setEditing(x); setShowForm(true); }} onToggle={handleToggle} />)}</div>
      )}
    </div>
  );
}
