"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { Controller, useForm, type Control, type FieldErrors, type UseFormRegister } from "react-hook-form";
import { z } from "zod";
import type { AppLocale } from "@/i18n/routing";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormField, Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { createStaffAction } from "../actions";
import type { TemporaryPasswordReveal } from "./temporary-password-dialog";

const createFormSchema = z.object({
  fullName: z.string().trim().min(2, "nameRequired").max(120, "nameTooLong"),
  email: z.string().trim().email("invalidEmail"),
  role: z.enum(["admin", "employee"]),
});

type CreateFormValues = z.infer<typeof createFormSchema>;

function CreateRoleSelect({ control }: { control: Control<CreateFormValues> }) {
  const t = useTranslations("staff");
  const tAuth = useTranslations("auth");
  const roleId = React.useId();

  return (
    <FormField id={roleId} label={t("fields.role")} required>
      <Controller
        control={control}
        name="role"
        render={({ field }) => (
          <Select value={field.value} onValueChange={field.onChange}>
            <SelectTrigger id={roleId}>
              <SelectValue placeholder={t("fields.rolePlaceholder")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="employee">{tAuth("roles.employee")}</SelectItem>
              <SelectItem value="admin">{tAuth("roles.admin")}</SelectItem>
            </SelectContent>
          </Select>
        )}
      />
    </FormField>
  );
}

function CreateStaffFields({
  register,
  control,
  errors,
}: {
  register: UseFormRegister<CreateFormValues>;
  control: Control<CreateFormValues>;
  errors: FieldErrors<CreateFormValues>;
}) {
  const t = useTranslations("staff");
  const nameId = React.useId();
  const emailId = React.useId();

  return (
    <>
      <FormField
        id={nameId}
        label={t("fields.fullName")}
        required
        error={errors.fullName?.message ? t(`errors.${errors.fullName.message}`) : undefined}
      >
        <Input
          id={nameId}
          autoComplete="name"
          hasError={Boolean(errors.fullName)}
          placeholder={t("fields.fullNamePlaceholder")}
          {...register("fullName")}
        />
      </FormField>
      <FormField
        id={emailId}
        label={t("fields.email")}
        required
        error={errors.email?.message ? t(`errors.${errors.email.message}`) : undefined}
      >
        <Input
          id={emailId}
          type="email"
          dir="ltr"
          autoComplete="email"
          hasError={Boolean(errors.email)}
          placeholder={t("fields.emailPlaceholder")}
          {...register("email")}
        />
      </FormField>
      <CreateRoleSelect control={control} />
    </>
  );
}

function useCreateStaffSubmit({
  onCancel,
  onSuccess,
}: {
  onCancel: () => void;
  onSuccess: (reveal: TemporaryPasswordReveal) => void;
}) {
  const t = useTranslations("staff");
  const locale = useLocale() as AppLocale;
  const { toast } = useToast();
  const [serverError, setServerError] = React.useState<string | null>(null);

  async function onSubmit(values: CreateFormValues) {
    setServerError(null);
    const res = await createStaffAction({ ...values, locale });
    if (res.errorKey) {
      setServerError(t(`errors.${res.errorKey}`));
      return;
    }
    if (res.ok && res.temporaryPassword) {
      onCancel();
      toast({
        title: t("toasts.createdTitle"),
        description: t("toasts.createdDescription", { name: res.targetName ?? values.fullName }),
        tone: "success",
      });
      onSuccess({
        password: res.temporaryPassword,
        targetName: res.targetName ?? values.fullName,
        targetEmail: res.targetEmail ?? values.email,
        mode: "created",
      });
    }
  }

  return { serverError, onSubmit };
}

function CreateStaffForm({
  onCancel,
  onSuccess,
}: {
  onCancel: () => void;
  onSuccess: (reveal: TemporaryPasswordReveal) => void;
}) {
  const t = useTranslations("staff");
  const tCommon = useTranslations("common");
  const { serverError, onSubmit } = useCreateStaffSubmit({ onCancel, onSuccess });
  const { register, control, handleSubmit, formState: { errors, isSubmitting } } =
    useForm<CreateFormValues>({
      resolver: zodResolver(createFormSchema),
      defaultValues: { fullName: "", email: "", role: "employee" },
    });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-4">
      {serverError ? (
        <div role="alert" className="rounded-control border border-danger-border bg-danger-bg px-3 py-2 text-sm text-danger-fg">
          {serverError}
        </div>
      ) : null}
      <CreateStaffFields register={register} control={control} errors={errors} />
      <DialogFooter>
        <Button type="button" variant="outline" disabled={isSubmitting} onClick={onCancel}>
          {tCommon("cancel")}
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? t("dialogs.create.submitting") : t("dialogs.create.submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function CreateStaffDialog({
  open,
  onOpenChange,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (reveal: TemporaryPasswordReveal) => void;
}) {
  const t = useTranslations("staff");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("dialogs.create.title")}</DialogTitle>
          <DialogDescription>{t("dialogs.create.description")}</DialogDescription>
        </DialogHeader>
        {open ? (
          <CreateStaffForm onCancel={() => onOpenChange(false)} onSuccess={onSuccess} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
