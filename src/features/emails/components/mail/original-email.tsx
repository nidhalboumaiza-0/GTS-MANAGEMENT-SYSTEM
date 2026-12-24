"use client";

import * as React from "react";
import { ChevronDown, ChevronUp, MailOpen } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { EmailListItem } from "../../types";
import { LinkedText } from "../email-body-viewer";
import { PaneSection } from "@/components/ui/pane-section";

const FOLD_FROM = 900;
const FOLD_AT = 600;

/** Cuts at the end of a line or a word, and leaves out short leftovers that are not worth a click. */
export function foldBody(text: string): string | null {
  if (text.length <= FOLD_FROM) return null;
  const head = text.slice(0, FOLD_AT);
  const cut = Math.max(head.lastIndexOf("\n"), head.lastIndexOf(". ") + 1, FOLD_AT / 2);
  return head.slice(0, cut).trimEnd();
}

function BodyText({ body }: { body: string }) {
  const t = useTranslations("emails");
  const [open, setOpen] = React.useState(false);
  const textId = React.useId();
  const folded = foldBody(body);
  const Chevron = open ? ChevronUp : ChevronDown;

  return (
    <>
      <div id={textId} dir="auto" className="max-w-prose text-sm leading-relaxed break-words whitespace-pre-wrap text-foreground">
        <LinkedText text={folded && !open ? `${folded} …` : body} />
      </div>
      {folded ? (
        <Button type="button" size="sm" variant="outline" aria-expanded={open} aria-controls={textId} onClick={() => setOpen((v) => !v)}>
          <Chevron className="size-4" aria-hidden="true" />
          <span>{t(open ? "pane.showLess" : "pane.showAll")}</span>
        </Button>
      ) : null}
    </>
  );
}

export function OriginalEmail({ email }: { email: EmailListItem }) {
  const t = useTranslations("emails");
  const body = email.bodyText?.trim() ?? "";
  const notice = email.bodyPrunedAt || email.bodyText === null ? t("bodyPrunedNotice") : t("emptyBody");
  const isMissing = Boolean(email.bodyPrunedAt) || body === "";

  return (
    <PaneSection icon={MailOpen} title={t("pane.originalTitle")} className="bg-background">
      {isMissing ? <p className="max-w-prose text-sm text-muted-foreground">{notice}</p> : <BodyText body={body} />}
    </PaneSection>
  );
}
