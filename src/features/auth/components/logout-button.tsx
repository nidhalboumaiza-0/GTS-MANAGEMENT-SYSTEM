"use client";

import * as React from "react";
import { LogOut } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { AppLocale } from "@/i18n/routing";
import { logoutAction } from "../actions";

export function LogoutButton({
  variant = "outline",
  size = "sm",
  className,
}: {
  variant?: "outline" | "ghost" | "secondary";
  size?: "sm" | "default";
  className?: string;
}) {
  const locale = useLocale() as AppLocale;
  const t = useTranslations("auth");
  const [isPending, startTransition] = React.useTransition();

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={isPending}
      className={className}
      onClick={() => {
        startTransition(async () => {
          await logoutAction(locale);
        });
      }}
    >
      <LogOut className="size-4 rtl:rotate-180" aria-hidden="true" />
      <span>{t("logout")}</span>
    </Button>
  );
}
