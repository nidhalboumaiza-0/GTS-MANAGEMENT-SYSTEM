"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, KeyRound } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  useForm,
  type FieldErrors,
  type UseFormRegister,
} from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { changePasswordAction } from "../actions";
import type { PasswordChangeErrorKey } from "../password-errors";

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

function ChangePasswordAlert({
  errorKey,
}: {
  errorKey: PasswordChangeErrorKey;
}) {
  const t = useTranslations("auth.changePassword");
  const tErrors = useTranslations("auth.errors");

  return (
    <div
      role="alert"
      className="space-y-2 rounded-control border border-danger-border bg-danger-bg p-3 text-start text-sm font-medium text-danger-fg"
    >
      <div className="flex items-start gap-2">
        <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>{tErrors(errorKey)}</span>
      </div>
      {errorKey === "sessionExpired" ? (
        <Link
          href="/login"
          className="inline-block text-xs font-semibold underline underline-offset-4"
        >
          {t("signInAgain")}
        </Link>
      ) : null}
    </div>
  );
}

function PasswordRulesBox({ rulesId }: { rulesId: string }) {
  const t = useTranslations("auth.changePassword");
  return (
    <div
      id={rulesId}
      className="rounded-control border border-border bg-muted/40 px-3 py-2 text-start text-xs text-muted-foreground"
    >
      <p className="font-medium text-foreground">{t("rulesTitle")}</p>
      <ul className="mt-1 list-disc space-y-0.5 ps-4">
        <li>{t("ruleLength")}</li>
        <li>{t("ruleDifferent")}</li>
      </ul>
    </div>
  );
}

function ChangePasswordFields({
  rulesId,
  register,
  errors,
  isPending,
}: {
  rulesId: string;
  register: UseFormRegister<ChangePasswordFormValues>;
  errors: FieldErrors<ChangePasswordFormValues>;
  isPending: boolean;
}) {
  const t = useTranslations("auth.changePassword");
  const tErrors = useTranslations("auth.errors");
  const pwdError = errors.newPassword ? tErrors("passwordTooShort") : undefined;
  const confirmError = errors.confirmPassword
    ? tErrors("passwordMismatch")
    : undefined;

  return (
    <>
      <div className="space-y-2">
        <FormField id="new-password" label={t("newPasswordLabel")} error={pwdError} required>
          <Input
            id="new-password"
            type="password"
            autoComplete="new-password"
            aria-describedby={rulesId}
            hasError={Boolean(errors.newPassword)}
            disabled={isPending}
            {...register("newPassword")}
          />
        </FormField>
        <PasswordRulesBox rulesId={rulesId} />
      </div>
      <FormField id="confirm-password" label={t("confirmPasswordLabel")} error={confirmError} required>
        <Input
          id="confirm-password"
          type="password"
          autoComplete="new-password"
          hasError={Boolean(errors.confirmPassword)}
          disabled={isPending}
          {...register("confirmPassword")}
        />
      </FormField>
    </>
  );
}

export function ChangePasswordForm() {
  const locale = useLocale() as AppLocale;
  const t = useTranslations("auth.changePassword");
  const [serverErrorKey, setServerErrorKey] =
    React.useState<PasswordChangeErrorKey | null>(null);
  const [isPending, startTransition] = React.useTransition();
  const rulesId = React.useId();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordFormSchema),
    defaultValues: { newPassword: "", confirmPassword: "" },
  });

  function onSubmit(values: ChangePasswordFormValues) {
    setServerErrorKey(null);
    startTransition(async () => {
      const result = await changePasswordAction({
        newPassword: values.newPassword,
        confirmPassword: values.confirmPassword,
        locale,
      });
      if (result?.errorKey) {
        setServerErrorKey(result.errorKey as PasswordChangeErrorKey);
      }
    });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      {serverErrorKey ? <ChangePasswordAlert errorKey={serverErrorKey} /> : null}

      <ChangePasswordFields
        rulesId={rulesId}
        register={register}
        errors={errors}
        isPending={isPending}
      />

      <Button type="submit" className="w-full" disabled={isPending}>
        <KeyRound className="size-4" aria-hidden="true" />
        <span>{isPending ? t("submitting") : t("submit")}</span>
      </Button>
    </form>
  );
}
