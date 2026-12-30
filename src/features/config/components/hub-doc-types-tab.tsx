"use client";

import * as React from "react";
import { Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { safeDeleteDocumentTypeAction } from "../requirements-hub-actions";
import type { HubDocTypeItem } from "../requirements-hub-types";
import { getConfigLocalizedName } from "../types";
import { CatalogConfigView } from "./catalog-config-view";

function UsageTable({ documentTypes, locale, onRequestDelete }: { documentTypes: HubDocTypeItem[]; locale: AppLocale; onRequestDelete: (dt: HubDocTypeItem) => void }) {
  const t = useTranslations("config.hub.docTypes");
  return (
    <div className="space-y-3 rounded-card border border-border bg-surface p-4">
      <div className="space-y-0.5"><h3 className="text-sm font-semibold text-foreground">{t("usageTitle")}</h3><p className="text-xs text-muted-foreground">{t("usageDesc")}</p></div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead><tr className="border-b border-border text-xs text-muted-foreground"><th className="py-2 pe-3 text-start font-medium">{t("colType")}</th><th className="px-2 py-2 text-start font-medium">{t("colLists")}</th><th className="px-2 py-2 text-start font-medium">{t("colStudents")}</th><th className="py-2 ps-2 text-end font-medium">{t("colDelete")}</th></tr></thead>
          <tbody className="divide-y divide-border">
            {documentTypes.map((dt) => {
              const canDelete = dt.listUsageCount === 0 && dt.studentUsageCount === 0;
              return (
                <tr key={dt.id}>
                  <td className="py-2 pe-3 font-medium text-foreground">{getConfigLocalizedName(dt, locale)}</td>
                  <td className="px-2 py-2 tabular-nums text-muted-foreground">{dt.listUsageCount}</td>
                  <td className="px-2 py-2 tabular-nums text-muted-foreground">{dt.studentUsageCount}</td>
                  <td className="py-2 ps-2 text-end">{canDelete ? <Button type="button" variant="ghost" size="sm" className="text-danger-fg hover:bg-danger-bg" onClick={() => onRequestDelete(dt)}><Trash2 className="size-3.5" aria-hidden="true" /><span>{t("deleteUnused")}</span></Button> : <Badge tone="neutral">{t("inUse")}</Badge>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function HubDocTypesTab({ documentTypes }: { documentTypes: HubDocTypeItem[] }) {
  const t = useTranslations("config.hub.docTypes");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const { toast } = useToast();
  const [deleteTarget, setDeleteTarget] = React.useState<HubDocTypeItem | null>(null);

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const res = await safeDeleteDocumentTypeAction({ documentTypeId: deleteTarget.id, locale });
    setDeleteTarget(null);
    if (!res.ok) return toast({ title: t("deleteRefused"), tone: "danger" });
    toast({ title: t("deleted"), tone: "success" });
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <CatalogConfigView kind="documentTypes" items={documentTypes} />
      <UsageTable documentTypes={documentTypes} locale={locale} onRequestDelete={setDeleteTarget} />
      <ConfirmDialog open={deleteTarget !== null} onOpenChange={(o) => { if (!o) setDeleteTarget(null); }} title={t("confirmDeleteTitle", { name: deleteTarget ? getConfigLocalizedName(deleteTarget, locale) : "" })} description={t("confirmDeleteDesc")} confirmLabel={t("deleteUnused")} onConfirm={() => void handleConfirmDelete()} />
    </div>
  );
}
