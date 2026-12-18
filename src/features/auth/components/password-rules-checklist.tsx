"use client";

import { CheckCircle2, Circle, Info } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/** Live checklist of the password rules, updated as the user types. */
export function PasswordRulesChecklist({
  id,
  password,
  confirmation,
}: {
  id: string;
  password: string;
  confirmation: string;
}) {
  const t = useTranslations("auth.changePassword");
  const rules = [
    { key: "ruleLength", met: password.length >= 8 && password.length <= 128 },
    { key: "ruleMatch", met: confirmation.length > 0 && password === confirmation },
  ] as const;

  return (
    <div
      id={id}
      className="rounded-card border border-border bg-surface-subtle px-4 py-3 text-start text-sm"
    >
      <p className="font-medium text-foreground">{t("rulesTitle")}</p>
      <ul className="mt-2 space-y-1.5" aria-live="polite">
        {rules.map((rule) => (
          <li
            key={rule.key}
            className={cn(
              "flex items-center gap-2 transition-colors duration-fast ease-out",
              rule.met ? "text-success-fg" : "text-muted-foreground",
            )}
          >
            {rule.met ? (
              <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
            ) : (
              <Circle className="size-4 shrink-0" aria-hidden="true" />
            )}
            <span>{t(rule.key)}</span>
            <span className="sr-only">{rule.met ? t("ruleMet") : t("ruleNotMet")}</span>
          </li>
        ))}
        <li className="flex items-center gap-2 text-muted-foreground">
          <Info className="size-4 shrink-0" aria-hidden="true" />
          <span>{t("ruleDifferent")}</span>
        </li>
      </ul>
    </div>
  );
}
