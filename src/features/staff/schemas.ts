import { z } from "zod";
import { routing } from "@/i18n/routing";

const localeEnum = z.enum(routing.locales);
const roleEnum = z.enum(["admin", "employee"]);

export const createStaffSchema = z.object({
  fullName: z.string().trim().min(2, "nameRequired").max(120, "nameTooLong"),
  email: z.string().trim().email("invalidEmail"),
  role: roleEnum,
  locale: localeEnum,
});

export const updateStaffSchema = z.object({
  staffId: z.string().uuid("invalidStaff"),
  fullName: z.string().trim().min(2, "nameRequired").max(120, "nameTooLong"),
  role: roleEnum,
  locale: localeEnum,
});

export const resetPasswordSchema = z.object({
  staffId: z.string().uuid("invalidStaff"),
  locale: localeEnum,
});

export const disableStaffSchema = z.object({
  staffId: z.string().uuid("invalidStaff"),
  reassignToId: z
    .string()
    .uuid("invalidReassignTarget")
    .optional()
    .or(z.literal("")),
  locale: localeEnum,
});

export const enableStaffSchema = z.object({
  staffId: z.string().uuid("invalidStaff"),
  locale: localeEnum,
});

export const setStaffRoleSchema = z.object({
  staffId: z.string().uuid("invalidStaff"),
  role: roleEnum,
  locale: localeEnum,
});

export type CreateStaffInput = z.infer<typeof createStaffSchema>;
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type DisableStaffInput = z.infer<typeof disableStaffSchema>;
export type EnableStaffInput = z.infer<typeof enableStaffSchema>;
export type SetStaffRoleInput = z.infer<typeof setStaffRoleSchema>;
