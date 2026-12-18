"use client";

import { useTranslations } from "next-intl";
import { resolveUniversityPreview } from "../cascade";
import type { CascadeUniversityOption } from "../types";

export function ApplicationPreviewCard({
  university,
  levelCode,
}: {
  university: CascadeUniversityOption | undefined;
  levelCode: string;
}) {
  const t = useTranslations("applications.preview");
  const preview = resolveUniversityPreview(university, levelCode);
  if (!university || !preview) return null;

  return (
    <div className="space-y-2.5 rounded-card border border-border bg-muted/40 p-3 text-xs">
      <p className="font-semibold text-foreground">{t("title", { name: university.name })}</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div>
          <p className="font-medium text-muted-foreground">{t("howToApply")}</p>
          <p dir="ltr" className="mt-0.5 line-clamp-3 whitespace-pre-wrap text-foreground">
            {preview.howToApply || t("notSpecified")}
          </p>
        </div>
        <div>
          <p className="font-medium text-muted-foreground">{t("languageRequirement")}</p>
          <p dir="ltr" className="mt-0.5 line-clamp-3 whitespace-pre-wrap text-foreground">
            {preview.languageRequirement || t("notSpecified")}
          </p>
        </div>
      </div>
      {preview.requiredDocuments.length > 0 ? (
        <div>
          <p className="font-medium text-muted-foreground">{t("requiredDocuments")}</p>
          <ul dir="ltr" className="mt-1 flex flex-wrap gap-1.5">
            {preview.requiredDocuments.slice(0, 8).map((doc, idx) => (
              <li
                key={idx}
                className="rounded-badge border border-border bg-surface px-2 py-0.5 text-foreground"
              >
                {doc}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
