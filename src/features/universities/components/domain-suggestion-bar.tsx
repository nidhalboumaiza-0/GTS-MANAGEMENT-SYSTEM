"use client";

import * as React from "react";
import { Building2, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { dismissUniversityDomainAction } from "../ai-actions";

export function DomainSuggestionBar({
  domain,
  emailId,
  onDismissed,
}: {
  domain: string;
  emailId: string;
  onDismissed?: (domain: string) => void;
}) {
  const ta = useTranslations("universities.aiCatalog");
  const locale = useLocale() as AppLocale;
  const { toast } = useToast();
  const [hidden, setHidden] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  if (hidden) return null;

  async function handleDismiss() {
    setBusy(true);
    const res = await dismissUniversityDomainAction({ domain, locale });
    setBusy(false);
    if (!res.ok) return toast({ title: ta("errors.actionFailed"), tone: "danger" });
    setHidden(true);
    onDismissed?.(domain);
  }

  const href = `/universities/new?domain=${encodeURIComponent(domain)}&fromEmail=${encodeURIComponent(emailId)}`;
  return (
    <div data-slot="domain-suggestion" className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-primary-border bg-primary-subtle px-3 py-2 text-xs text-foreground">
      <span className="inline-flex min-w-0 items-center gap-1.5 font-medium">
        <Building2 className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
        <bdi dir="ltr" className="truncate">{domain}</bdi>
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        <Button asChild size="sm" variant="outline" className="h-7 bg-surface px-2.5 text-xs"><Link href={href}>{ta("addUniversitySuggestion", { domain })}</Link></Button>
        <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground" disabled={busy} onClick={() => void handleDismiss()}>
          <X className="size-3.5" aria-hidden="true" /><span>{ta("dismissDomain")}</span>
        </Button>
      </div>
    </div>
  );
}
