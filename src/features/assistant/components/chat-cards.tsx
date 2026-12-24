"use client";

import * as React from "react";
import { AlertTriangle, Check, Copy, ExternalLink, FileText, Mail, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { ChatEmailDraftCard, ChatPdfFormCard, ChatStatsCard, ChatStructuredCard, ChatStudentChoiceCard } from "../chat/types";

function EmailDraftCardView({ card }: { card: ChatEmailDraftCard }) {
  const t = useTranslations("assistant.cards");
  const [copied, setCopied] = React.useState(false);

  async function copyDraft() {
    await navigator.clipboard.writeText(`${card.subject}\n\n${card.body}`).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="space-y-2 rounded-card border border-border bg-surface p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 font-semibold text-foreground"><Mail className="size-4 text-primary" aria-hidden="true" /><span>{t("emailDraftTitle")}</span></span>
        <Button type="button" size="sm" variant="outline" onClick={copyDraft}>
          {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
          <span>{copied ? t("copied") : t("copy")}</span>
        </Button>
      </div>
      <div className="space-y-1 text-xs text-muted-foreground">
        <p><span className="font-medium text-foreground">{t("recipient")}:</span> <span dir="ltr">{card.recipient}</span></p>
        <p><span className="font-medium text-foreground">{t("subject")}:</span> <span dir="auto">{card.subject}</span></p>
      </div>
      <pre dir="auto" className="whitespace-pre-wrap rounded-control bg-surface-subtle p-2.5 font-sans text-xs text-foreground">{card.body}</pre>
      {card.isNoReply ? <p className="flex items-center gap-1.5 text-xs font-medium text-danger-fg"><AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" /><span>{t("noReplyWarning")}</span></p> : null}
      <p className="flex items-center gap-1.5 text-xs text-warning-fg"><AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" /><span>{t("noSendWarning")}</span></p>
    </div>
  );
}

function PdfFormCardView({ card }: { card: ChatPdfFormCard }) {
  const t = useTranslations("assistant.cards");
  return (
    <div className="space-y-2 rounded-card border border-border bg-surface p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 font-semibold text-foreground"><FileText className="size-4 text-primary" aria-hidden="true" /><span dir="auto">{card.templateName}</span></span>
        <Badge tone="info">{t("answeredRatio", { answered: card.answeredCount, total: card.totalQuestions })}</Badge>
      </div>
      <div className="flex flex-wrap gap-2 text-xs">
        {card.missingCount > 0 ? <Badge tone="warning">{t("missingCount", { count: card.missingCount })}</Badge> : null}
        {card.warningsCount > 0 ? <Badge tone="danger">{t("warningsCount", { count: card.warningsCount })}</Badge> : null}
      </div>
      <Button asChild size="sm" variant="outline">
        <Link href={card.previewHref}><ExternalLink className="size-3.5" aria-hidden="true" /><span>{t("openPreview")}</span></Link>
      </Button>
    </div>
  );
}

function StatsMiniCardView({ card }: { card: ChatStatsCard }) {
  const t = useTranslations("assistant.cards");
  return (
    <div className="space-y-2 rounded-card border border-border bg-surface p-3 text-xs">
      <p className="font-semibold text-foreground">{card.title}</p>
      <div className="divide-y divide-border">
        {card.rows.map((r, i) => (
          <div key={`${r.label}-${i}`} className="flex items-center justify-between gap-2 py-1.5">
            <span className="truncate text-muted-foreground">{r.label}</span>
            <span className="shrink-0 font-medium tabular-nums text-foreground">{r.tooSmall ? t("notEnoughData") : r.value}{typeof r.sampleSize === "number" ? ` (n=${r.sampleSize})` : ""}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function StudentChoicesCardView({ card }: { card: ChatStudentChoiceCard }) {
  const t = useTranslations("assistant.cards");
  return (
    <div className="space-y-2 rounded-card border border-border bg-surface p-3 text-xs">
      <p className="flex items-center gap-1.5 font-semibold text-foreground"><Users className="size-3.5 text-primary" aria-hidden="true" /><span>{t("chooseStudentTitle")}</span></p>
      <div className="flex flex-wrap gap-1.5">
        {card.choices.map((c) => (
          <Button key={c.id} asChild size="sm" variant="outline" className="h-7 text-xs">
            <Link href={c.href}><span dir="auto">{c.label}</span><ExternalLink className="size-3" aria-hidden="true" /></Link>
          </Button>
        ))}
      </div>
    </div>
  );
}

export function ChatCardsList({ cards }: { cards: ChatStructuredCard[] | null }) {
  if (!cards || cards.length === 0) return null;
  return (
    <div className="mt-2 space-y-2">
      {cards.map((card, i) => {
        if (card.kind === "email_draft") return <EmailDraftCardView key={`draft-${i}`} card={card} />;
        if (card.kind === "pdf_form") return <PdfFormCardView key={`pdf-${i}`} card={card} />;
        if (card.kind === "student_choices") return <StudentChoicesCardView key={`stu-${i}`} card={card} />;
        return <StatsMiniCardView key={`stats-${i}`} card={card} />;
      })}
    </div>
  );
}
