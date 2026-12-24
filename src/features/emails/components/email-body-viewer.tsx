"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

const LINK_SPLIT_RE = /(https?:\/\/[^\s\]<>"]+)/g;

/** Plain text of an email with its web links made clickable. */
export function LinkedText({ text }: { text: string }) {
  return text.split(LINK_SPLIT_RE).map((chunk, idx) =>
    /^https?:\/\//i.test(chunk) ? (
      <a
        key={`${idx}-${chunk.slice(0, 12)}`}
        href={chunk}
        target="_blank"
        rel="noopener noreferrer nofollow"
        className="break-all text-primary underline underline-offset-2 hover:text-primary-hover"
        dir="ltr"
      >
        {chunk}
      </a>
    ) : (
      <React.Fragment key={idx}>{chunk}</React.Fragment>
    ),
  );
}

export function EmailBodyViewer({
  bodyText,
  bodyPrunedAt,
}: {
  bodyText: string | null;
  bodyPrunedAt: string | null;
}) {
  const t = useTranslations("emails");

  if (bodyPrunedAt || bodyText === null) {
    return (
      <p className="rounded-control border border-border bg-surface-subtle px-3 py-2 text-xs text-muted-foreground">
        {t("bodyPrunedNotice")}
      </p>
    );
  }

  if (!bodyText.trim()) {
    return (
      <p className="text-xs italic text-muted-foreground">{t("emptyBody")}</p>
    );
  }

  return (
    <div className="whitespace-pre-wrap break-words rounded-control border border-border bg-surface-subtle p-3 text-sm leading-relaxed text-foreground">
      <LinkedText text={bodyText} />
    </div>
  );
}
