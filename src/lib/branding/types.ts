export interface AgencyBranding {
  id: string;
  slug: string;
  name: string;
  saasName: string;
  logoPath: string | null;
  logoUrl: string | null;
  primaryColor: string;
  defaultLocale: "fr" | "en" | "ar";
  onboardingCompleted: boolean;
}

export const DEFAULT_AGENCY_BRANDING: AgencyBranding = {
  id: "00000000-0000-4000-8000-000000000001",
  slug: "gts",
  name: "GTS Going To Study",
  saasName: "GTS Management",
  logoPath: null,
  logoUrl: null,
  primaryColor: "#1d4ed8",
  defaultLocale: "fr",
  onboardingCompleted: true,
};
