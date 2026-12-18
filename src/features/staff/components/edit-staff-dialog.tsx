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
import { updateStaffAction } from "../actions";
import type { StaffMember, StaffRole } from "../types";

const editFormSchema = z.object({
  fullName: z.string().trim().min(2, "nameRequired").max(120, "nameTooLong"),
  role: z.enum(["admin", "employee"]),
});

type EditFormValues = z.infer<typeof editFormSchema>;

function EditStaffFields({
  register,
  control,
  errors,
  isSelf,
}: {
  register: UseFormRegister<EditFormValues>;
  control: Control<EditFormValues>;
  errors: FieldErrors<EditFormValues>;
  isSelf: boolean;
}) {
  const t = useTranslations("staff");
  const tAuth = useTranslations("auth");
  const nameId = React.useId();
  const roleId = React.useId();

  return (
    <>
      <FormField
        id={nameId}
        label={t("fields.fullName")}
        required
        error={errors.fullName?.message ? t(`errors.${errors.fullName.message}`) : undefined}
      >
        <Input id={nameId} placeholder={t("fields.fullNamePlaceholder")} hasError={Boolean(errors.fullName)} {...register("fullName")} />
      </FormField>
      <FormField
        id={roleId}
        label={t("fields.role")}
        hint={isSelf ? t("dialogs.edit.selfRoleHint") : undefined}
      >
        <Controller
          control={control}
          name="role"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange} disabled={isSelf}>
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
    </>
  );
}

function useEditStaffSubmit(staffId: string, onClose: () => void) {
  const t = useTranslations("staff");
  const locale = useLocale() as AppLocale;
  const { toast } = useToast();
  const [serverError, setServerError] = React.useState<string | null>(null);

  async function onSubmit(values: EditFormValues) {
    setServerError(null);
    const res = await updateStaffAction({
      staffId,
      fullName: values.fullName,
      role: values.role as StaffRole,
      locale,
    });
    if (res.errorKey) {
      setServerError(t(`errors.${res.errorKey}`));
      return;
    }
    onClose();
    toast({
      title: t("toasts.updatedTitle"),
      description: t("toasts.updatedDescription", { name: values.fullName }),
      tone: "success",
    });
  }

  return { serverError, onSubmit };
}

function EditStaffForm({
  member,
  currentUserId,
  onClose,
}: {
  member: StaffMember;
  currentUserId: string;
  onClose: () => void;
}) {
  const t = useTranslations("staff");
  const tCommon = useTranslations("common");
  const { serverError, onSubmit } = useEditStaffSubmit(member.id, onClose);
  const { register, control, handleSubmit, formState: { errors, isSubmitting } } =
    useForm<EditFormValues>({
      resolver: zodResolver(editFormSchema),
      defaultValues: { fullName: member.fullName, role: member.role },
    });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-4">
      {serverError ? (
        <div role="alert" className="rounded-control border border-danger-border bg-danger-bg px-3 py-2 text-sm text-danger-fg">
          {serverError}
        </div>
      ) : null}
      <EditStaffFields
        register={register}
        control={control}
        errors={errors}
        isSelf={member.id === currentUserId}
      />
      <DialogFooter>
        <Button type="button" variant="outline" disabled={isSubmitting} onClick={onClose}>
          {tCommon("cancel")}
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? t("dialogs.edit.submitting") : t("dialogs.edit.submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function EditStaffDialog({
  member,
  currentUserId,
  open,
  onOpenChange,
}: {
  member: StaffMember | null;
  currentUserId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("staff");
  if (!member) return null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("dialogs.edit.title")}</DialogTitle>
          <DialogDescription>{member.email}</DialogDescription>
        </DialogHeader>
        {open ? (
          <EditStaffForm
            key={member.id}
            member={member}
            currentUserId={currentUserId}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
