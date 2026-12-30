import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Arabic, Plus_Jakarta_Sans } from "next/font/google";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import {
  getMessages,
  getTranslations,
  setRequestLocale,
} from "next-intl/server";
import { notFound } from "next/navigation";
import { DirectionProvider } from "@/components/layout/direction-provider";
import { ThemeProvider } from "@/components/layout/theme-provider";
import { AppToastProvider } from "@/components/ui/toast";
import { routing } from "@/i18n/routing";
import { buildBrandThemeCss } from "@/lib/branding/colors";
import { getCurrentRequestBranding } from "@/lib/branding/server";
import { THEME_BOOTSTRAP_SCRIPT } from "@/lib/theme/constants";
import { getRequestThemePreference, getThemeViewportConfig } from "@/lib/theme/server";
import { cn } from "@/lib/utils";
import "../globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-latin",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const ibmPlexSansArabic = IBM_Plex_Sans_Arabic({
  variable: "--font-arabic",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = await getTranslations({ locale, namespace: "metadata" });

  return {
    title: t("title"),
    description: t("description"),
  };
}

export async function generateViewport(): Promise<Viewport> {
  return getThemeViewportConfig();
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);
  const [messages, initialTheme, branding] = await Promise.all([
    getMessages(),
    getRequestThemePreference(),
    getCurrentRequestBranding(),
  ]);
  const brandCss = buildBrandThemeCss(branding.primaryColor);
  const dir = locale === "ar" ? "rtl" : "ltr";

  return (
    <html
      lang={locale}
      dir={dir}
      data-theme-mode={initialTheme}
      suppressHydrationWarning
      style={initialTheme === "system" ? undefined : { colorScheme: initialTheme }}
      className={cn(
        plusJakartaSans.variable,
        ibmPlexSansArabic.variable,
        "h-full antialiased",
        initialTheme === "dark" && "dark",
      )}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP_SCRIPT }} />
        <style id="agency-brand-theme" dangerouslySetInnerHTML={{ __html: brandCss }} />
      </head>
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <NextIntlClientProvider locale={locale} messages={messages}>
          <ThemeProvider initialMode={initialTheme}>
            <DirectionProvider dir={dir}>
              <AppToastProvider>{children}</AppToastProvider>
            </DirectionProvider>
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
