"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, KeyRound } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/input";
import type { AppLocale } from "@/i18n/routing";
import { changePasswordAction } from "../actions";

const changePasswordFormSchema = z
  .object({
    newPassword: z.string().min(8).max(128),
    confirmPassword: z.string().min(8).max(128),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "passwordMismatch",
  });

type ChangePasswordFormValues = z.infer<typeof changePasswordFormSchema>;

export function ChangePasswordForm() {
  const locale = useLocale() as AppLocale;
  const t = useTranslations("auth.changePassword");
  const tErrors = useTranslations("auth.errors");
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordFormSchema),
    defaultValues: {
      newPassword: "",
      confirmPassword: "",
    },
  });

  function onSubmit(values: ChangePasswordFormValues) {
    setServerError(null);
    startTransition(async () => {
      const result = await changePasswordAction({
        newPassword: values.newPassword,
        confirmPassword: values.confirmPassword,
        locale,
      });
      if (result?.errorKey) {
        setServerError(tErrors(result.errorKey));
      }
    });
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="space-y-4"
    >
      {serverError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-control border border-danger-border bg-danger-bg p-3 text-start text-sm font-medium text-danger-fg"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{serverError}</span>
        </div>
      ) : null}

      <FormField
        id="new-password"
        label={t("newPasswordLabel")}
        hint={t("passwordHint")}
        error={errors.newPassword ? tErrors("passwordTooShort") : undefined}
        required
      >
        <Input
          id="new-password"
          type="password"
          autoComplete="new-password"
          hasError={Boolean(errors.newPassword)}
          disabled={isPending}
          {...register("newPassword")}
        />
      </FormField>

      <FormField
        id="confirm-password"
        label={t("confirmPasswordLabel")}
        error={
          errors.confirmPassword ? tErrors("passwordMismatch") : undefined
        }
        required
      >
        <Input
          id="confirm-password"
          type="password"
          autoComplete="new-password"
          hasError={Boolean(errors.confirmPassword)}
          disabled={isPending}
          {...register("confirmPassword")}
        />
      </FormField>

      <Button type="submit" className="w-full" disabled={isPending}>
        <KeyRound className="size-4" aria-hidden="true" />
        <span>{isPending ? t("submitting") : t("submit")}</span>
      </Button>
    </form>
  );
}
