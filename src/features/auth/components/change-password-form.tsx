"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, KeyRound, Loader2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  useForm,
  useWatch,
  type Control,
  type FieldErrors,
  type UseFormRegister,
} from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { changePasswordAction } from "../actions";
import type { PasswordChangeErrorKey } from "../password-errors";
import { PasswordInput } from "./password-input";
import { PasswordRulesChecklist } from "./password-rules-checklist";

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

function ChangePasswordFields({
  rulesId,
  register,
  errors,
  isPending,
  control,
}: {
  rulesId: string;
  control: Control<ChangePasswordFormValues>;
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
  const [password = "", confirmation = ""] = useWatch({
    control,
    name: ["newPassword", "confirmPassword"],
  });

  return (
    <>
      <FormField id="new-password" label={t("newPasswordLabel")} error={pwdError} required>
        <PasswordInput
          id="new-password"
          autoComplete="new-password"
          placeholder={t("newPasswordPlaceholder")}
          aria-describedby={rulesId}
          hasError={Boolean(errors.newPassword)}
          disabled={isPending}
          {...register("newPassword")}
        />
      </FormField>
      <FormField id="confirm-password" label={t("confirmPasswordLabel")} error={confirmError} required>
        <PasswordInput
          id="confirm-password"
          autoComplete="new-password"
          placeholder={t("confirmPasswordPlaceholder")}
          hasError={Boolean(errors.confirmPassword)}
          disabled={isPending}
          {...register("confirmPassword")}
        />
      </FormField>
      <PasswordRulesChecklist id={rulesId} password={password} confirmation={confirmation} />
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
    control,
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
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      {serverErrorKey ? <ChangePasswordAlert errorKey={serverErrorKey} /> : null}

      <ChangePasswordFields
        rulesId={rulesId}
        control={control}
        register={register}
        errors={errors}
        isPending={isPending}
      />

      <Button type="submit" size="lg" className="w-full" disabled={isPending}>
        {isPending ? (
          <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        ) : (
          <KeyRound className="size-4" aria-hidden="true" />
        )}
        <span>{isPending ? t("submitting") : t("submit")}</span>
      </Button>
    </form>
  );
}
