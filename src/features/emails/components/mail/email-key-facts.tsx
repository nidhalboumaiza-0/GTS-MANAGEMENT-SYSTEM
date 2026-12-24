"use client";

import * as React from "react";
import { ListChecks } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import type { EmailExtractedFacts, EmailListItem } from "../../types";
import { AiMarker } from "./ai-marker";
import { useMailDates } from "./mail-dates";
import { PaneSection } from "@/components/ui/pane-section";

function useAmountLabel() {
  const format = useFormatter();
  return ({ amountMinor, currency }: EmailExtractedFacts): string | null => {
    if (amountMinor === null || !currency) return null;
    const style = { style: "currency", currency } as const;
    const digits = new Intl.NumberFormat("en", style).resolvedOptions().maximumFractionDigits ?? 2;
    return format.number(amountMinor / 10 ** digits, style);
  };
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-semibold break-words text-foreground">{children}</dd>
    </div>
  );
}

function FactsList({ facts }: { facts: EmailExtractedFacts }) {
  const t = useTranslations("emails.pane");
  const amount = useAmountLabel()(facts);
  if (!amount && !facts.referenceNumber && !facts.programName) return null;
  return (
    <dl className="flex flex-wrap gap-x-10 gap-y-3">
      {amount ? <Fact label={t("amount")}><bdi>{amount}</bdi></Fact> : null}
      {facts.programName ? <Fact label={t("program")}><bdi>{facts.programName}</bdi></Fact> : null}
      {facts.referenceNumber ? <Fact label={t("reference")}><bdi dir="ltr">{facts.referenceNumber}</bdi></Fact> : null}
    </dl>
  );
}

/** What the email says, in two seconds: summary, documents asked for, amount, reference. */
export function EmailKeyFacts({ email }: { email: EmailListItem }) {
  const t = useTranslations("emails");
  const { aiText } = useMailDates();
  if (!email.summary) return null;
  const documents = email.extracted?.documentsList ?? [];

  return (
    <PaneSection icon={ListChecks} title={t("pane.keyFactsTitle")} aside={<AiMarker label={t("pane.readByAi")} />}>
      <p dir="auto" className="max-w-prose text-base leading-relaxed text-pretty text-foreground">{aiText(email.summary)}</p>
      {documents.length > 0 ? (
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">{t("pane.documents")}</p>
          <ul className="list-disc space-y-1 ps-5 text-sm font-medium text-foreground marker:text-muted-foreground">
            {documents.map((doc) => <li key={doc}><bdi>{doc}</bdi></li>)}
          </ul>
        </div>
      ) : null}
      {email.extracted ? <FactsList facts={email.extracted} /> : null}
    </PaneSection>
  );
}
