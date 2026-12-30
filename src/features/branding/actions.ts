"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { routing, type AppLocale } from "@/i18n/routing";
import { requireAdmin } from "@/lib/auth";
import { normalizeHexColor } from "@/lib/branding/colors";
import {
  completeOnboardingSchema,
  finalizeLogoUploadSchema,
  prepareLogoUploadSchema,
  updateBrandingSchema,
  type BrandingErrorKey,
} from "./schemas";

const AGENCY_ASSETS_BUCKET = "agency-assets";

function revalidateAllLocales() {
  for (const loc of routing.locales) {
    revalidatePath(`/${loc}`, "layout");
  }
}

export async function updateAgencyBrandingAction(input: {
  name: string;
  saasName: string;
  primaryColor: string;
  defaultLocale: AppLocale;
  locale: AppLocale;
}): Promise<{ ok?: boolean; errorKey?: BrandingErrorKey }> {
  const parsed = updateBrandingSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireAdmin({ locale: parsed.data.locale, mode: "action" });
  const { error } = await session.supabase
    .from("agencies")
    .update({
      name: parsed.data.name,
      saas_name: parsed.data.saasName,
      primary_color: normalizeHexColor(parsed.data.primaryColor),
      default_locale: parsed.data.defaultLocale,
    })
    .eq("id", session.profile.agency_id);

  if (error) return { errorKey: "actionFailed" };
  revalidateAllLocales();
  return { ok: true };
}

export async function completeDirectorOnboardingAction(input: {
  agencyName: string;
  saasName: string;
  primaryColor: string;
  directorFullName: string;
  locale: AppLocale;
}): Promise<{ ok?: boolean; errorKey?: BrandingErrorKey }> {
  const parsed = completeOnboardingSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireAdmin({ locale: parsed.data.locale, mode: "action" });
  const agencyRes = await session.supabase
    .from("agencies")
    .update({
      name: parsed.data.agencyName,
      saas_name: parsed.data.saasName,
      primary_color: normalizeHexColor(parsed.data.primaryColor),
      onboarding_completed: true,
    })
    .eq("id", session.profile.agency_id);
  if (agencyRes.error) return { errorKey: "actionFailed" };

  const profileRes = await session.supabase
    .from("profiles")
    .update({ full_name: parsed.data.directorFullName })
    .eq("id", session.user.id);
  if (profileRes.error) return { errorKey: "actionFailed" };

  revalidateAllLocales();
  return { ok: true };
}

export async function prepareAgencyLogoUploadAction(input: {
  ext: "png" | "jpg" | "webp";
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  size: number;
  locale: AppLocale;
}): Promise<{ ok?: boolean; signedUrl?: string; storagePath?: string; errorKey?: BrandingErrorKey }> {
  const parsed = prepareLogoUploadSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireAdmin({ locale: parsed.data.locale, mode: "action" });
  const storagePath = `${session.profile.agency_id}/logo/${crypto.randomUUID()}.${parsed.data.ext}`;
  const { data, error } = await session.supabase.storage
    .from(AGENCY_ASSETS_BUCKET)
    .createSignedUploadUrl(storagePath);

  if (error || !data?.signedUrl) return { errorKey: "storageError" };
  return { ok: true, signedUrl: data.signedUrl, storagePath: data.path };
}

export async function finalizeAgencyLogoUploadAction(input: {
  storagePath: string;
  locale: AppLocale;
}): Promise<{ ok?: boolean; errorKey?: BrandingErrorKey }> {
  const parsed = finalizeLogoUploadSchema.safeParse(input);
  if (!parsed.success) return { errorKey: "invalidInput" };

  const session = await requireAdmin({ locale: parsed.data.locale, mode: "action" });
  const prefix = `${session.profile.agency_id}/logo/`;
  if (!parsed.data.storagePath.startsWith(prefix)) return { errorKey: "invalidInput" };

  const { data: prev } = await session.supabase
    .from("agencies")
    .select("logo_path")
    .eq("id", session.profile.agency_id)
    .maybeSingle();

  const { error } = await session.supabase
    .from("agencies")
    .update({ logo_path: parsed.data.storagePath })
    .eq("id", session.profile.agency_id);
  if (error) return { errorKey: "actionFailed" };

  if (prev?.logo_path && prev.logo_path !== parsed.data.storagePath && prev.logo_path.startsWith(prefix)) {
    await session.supabase.storage.from(AGENCY_ASSETS_BUCKET).remove([prev.logo_path]);
  }
  revalidateAllLocales();
  return { ok: true };
}

export async function removeAgencyLogoAction(input: {
  locale: AppLocale;
}): Promise<{ ok?: boolean; errorKey?: BrandingErrorKey }> {
  const session = await requireAdmin({ locale: input.locale, mode: "action" });
  const prefix = `${session.profile.agency_id}/logo/`;
  const { data: prev } = await session.supabase
    .from("agencies")
    .select("logo_path")
    .eq("id", session.profile.agency_id)
    .maybeSingle();

  const { error } = await session.supabase
    .from("agencies")
    .update({ logo_path: null })
    .eq("id", session.profile.agency_id);
  if (error) return { errorKey: "actionFailed" };

  if (prev?.logo_path && prev.logo_path.startsWith(prefix)) {
    await session.supabase.storage.from(AGENCY_ASSETS_BUCKET).remove([prev.logo_path]);
  }
  revalidateAllLocales();
  return { ok: true };
}
