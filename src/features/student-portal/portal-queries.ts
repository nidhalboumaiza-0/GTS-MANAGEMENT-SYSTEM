import "server-only";
import { redirect } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { createClient } from "@/lib/supabase/server";
import {
  portalApplicationsResponseSchema,
  portalDocumentsResponseSchema,
  portalHomeResponseSchema,
  portalPaymentsResponseSchema,
  portalProfileResponseSchema,
  portalSessionResponseSchema,
  portalVisaResponseSchema,
} from "./schemas";

async function requirePortalClient(locale: AppLocale, allowMustChange = false) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect({ href: "/portal/login", locale });

  const { data, error } = await supabase.rpc("portal_get_session");
  const parsed = portalSessionResponseSchema.safeParse(data);
  if (error || !parsed.success) {
    redirect({ href: "/portal/login", locale });
    throw new Error("Unauthorized");
  }

  if (parsed.data.mustChangePassword && !allowMustChange) {
    redirect({ href: "/portal/account?first=1", locale });
    throw new Error("Password change required");
  }
  return { supabase, session: parsed.data };
}

export async function getPortalSession(locale: AppLocale, allowMustChange = false) {
  const { session } = await requirePortalClient(locale, allowMustChange);
  return session;
}

export async function getPortalHome(locale: AppLocale) {
  const { supabase, session } = await requirePortalClient(locale);
  const { data, error } = await supabase.rpc("portal_get_home");
  if (error) return { session, home: null };
  const parsed = portalHomeResponseSchema.safeParse(data);
  return { session, home: parsed.success ? parsed.data : null };
}

export async function getPortalDocuments(locale: AppLocale) {
  const { supabase, session } = await requirePortalClient(locale);
  const { data, error } = await supabase.rpc("portal_get_documents");
  if (error) return { session, docs: null };
  const parsed = portalDocumentsResponseSchema.safeParse(data);
  return { session, docs: parsed.success ? parsed.data : null };
}

export async function getPortalApplications(locale: AppLocale) {
  const { supabase, session } = await requirePortalClient(locale);
  const { data, error } = await supabase.rpc("portal_get_applications");
  if (error) return { session, applications: [] };
  const parsed = portalApplicationsResponseSchema.safeParse(data);
  return { session, applications: parsed.success ? parsed.data.applications : [] };
}

export async function getPortalVisa(locale: AppLocale) {
  const { supabase, session } = await requirePortalClient(locale);
  const { data, error } = await supabase.rpc("portal_get_visa");
  if (error) return { session, visaFiles: [] };
  const parsed = portalVisaResponseSchema.safeParse(data);
  return { session, visaFiles: parsed.success ? parsed.data.visaFiles : [] };
}

export async function getPortalProfile(locale: AppLocale) {
  const { supabase, session } = await requirePortalClient(locale);
  const { data, error } = await supabase.rpc("portal_get_profile");
  if (error) return { session, profile: null };
  const parsed = portalProfileResponseSchema.safeParse(data);
  return { session, profile: parsed.success ? parsed.data : null };
}

export async function getPortalPayments(locale: AppLocale) {
  const { supabase, session } = await requirePortalClient(locale);
  const { data, error } = await supabase.rpc("portal_get_payments");
  if (error) return { session, payments: null };
  const parsed = portalPaymentsResponseSchema.safeParse(data);
  return { session, payments: parsed.success ? parsed.data : null };
}
