import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { normalizeHexColor } from "./colors";
import { DEFAULT_AGENCY_BRANDING, type AgencyBranding } from "./types";

const LOGO_URL_TTL_SECONDS = 3600;

async function signAgencyLogo(logoPath: string | null): Promise<string | null> {
  if (!logoPath) return null;
  try {
    const admin = createAdminClient();
    const { data } = await admin.storage
      .from("agency-assets")
      .createSignedUrl(logoPath, LOGO_URL_TTL_SECONDS);
    return data?.signedUrl ?? null;
  } catch {
    return null;
  }
}

export const getAgencyBrandingById = cache(async (agencyId: string): Promise<AgencyBranding> => {
  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from("agencies")
      .select("id, slug, name, saas_name, logo_path, primary_color, default_locale, onboarding_completed")
      .eq("id", agencyId)
      .maybeSingle();

    if (!data) return DEFAULT_AGENCY_BRANDING;
    const logoUrl = await signAgencyLogo(data.logo_path);
    const locale = data.default_locale === "en" || data.default_locale === "ar" ? data.default_locale : "fr";

    return {
      id: data.id,
      slug: data.slug,
      name: data.name,
      saasName: data.saas_name,
      logoPath: data.logo_path,
      logoUrl,
      primaryColor: normalizeHexColor(data.primary_color),
      defaultLocale: locale,
      onboardingCompleted: data.onboarding_completed,
    };
  } catch {
    return DEFAULT_AGENCY_BRANDING;
  }
});

/** Resolves branding for the current authenticated staff or student user without throwing. */
export const getCurrentRequestBranding = cache(async (): Promise<AgencyBranding> => {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return DEFAULT_AGENCY_BRANDING;

    const { data: profile } = await supabase
      .from("profiles")
      .select("agency_id")
      .eq("id", user.id)
      .maybeSingle();
    if (profile?.agency_id) return getAgencyBrandingById(profile.agency_id);

    const admin = createAdminClient();
    const { data: stuAcc } = await admin
      .from("student_accounts")
      .select("agency_id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (stuAcc?.agency_id) return getAgencyBrandingById(stuAcc.agency_id);

    return DEFAULT_AGENCY_BRANDING;
  } catch {
    return DEFAULT_AGENCY_BRANDING;
  }
});
