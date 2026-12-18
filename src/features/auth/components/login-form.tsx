"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Loader2, LogIn } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useForm, type UseFormRegister, type FieldErrors } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/input";
import type { AppLocale } from "@/i18n/routing";
import { PasswordInput } from "./password-input";
import { loginAction } from "../actions";

const loginFormSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

type LoginFormValues = z.infer<typeof loginFormSchema>;

function LoginFields({
  register,
  errors,
  isPending,
}: {
  register: UseFormRegister<LoginFormValues>;
  errors: FieldErrors<LoginFormValues>;
  isPending: boolean;
}) {
  const t = useTranslations("auth.login");
  const tErrors = useTranslations("auth.errors");

  return (
    <>
      <FormField
        id="login-email"
        label={t("emailLabel")}
        error={errors.email ? tErrors("invalidEmail") : undefined}
        required
      >
        <Input
          id="login-email"
          type="email"
          autoComplete="email"
          autoFocus
          dir="ltr"
          placeholder={t("emailPlaceholder")}
          hasError={Boolean(errors.email)}
          disabled={isPending}
          {...register("email")}
        />
      </FormField>

      <FormField
        id="login-password"
        label={t("passwordLabel")}
        error={errors.password ? tErrors("passwordRequired") : undefined}
        required
      >
        <PasswordInput
          id="login-password"
          autoComplete="current-password"
          placeholder={t("passwordPlaceholder")}
          hasError={Boolean(errors.password)}
          disabled={isPending}
          {...register("password")}
        />
      </FormField>
    </>
  );
}

export function LoginForm() {
  const locale = useLocale() as AppLocale;
  const t = useTranslations("auth.login");
  const tErrors = useTranslations("auth.errors");
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { email: "", password: "" },
  });

  function onSubmit(values: LoginFormValues) {
    setServerError(null);
    startTransition(async () => {
      const result = await loginAction({
        email: values.email,
        password: values.password,
        locale,
      });
      if (result?.errorKey) {
        setServerError(tErrors(result.errorKey));
      }
    });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      {serverError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-control border border-danger-border bg-danger-bg p-3 text-start text-sm font-medium text-danger-fg"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{serverError}</span>
        </div>
      ) : null}

      <LoginFields register={register} errors={errors} isPending={isPending} />

      <Button type="submit" size="lg" className="w-full" disabled={isPending}>
        {isPending ? (
          <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        ) : (
          <LogIn className="size-4" aria-hidden="true" />
        )}
        <span>{isPending ? t("submitting") : t("submit")}</span>
      </Button>
    </form>
  );
}
