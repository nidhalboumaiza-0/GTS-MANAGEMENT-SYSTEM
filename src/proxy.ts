import createMiddleware from "next-intl/middleware";
import { NextRequest } from "next/server";
import { routing } from "@/i18n/routing";
import { refreshSessionCookies, updateSession } from "@/lib/supabase/proxy";

const handleI18nRouting = createMiddleware(routing);

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/api")) {
    return await updateSession(request);
  }

  // Refresh Supabase session first so request.cookies holds the updated tokens
  // before next-intl constructs NextResponse.next({ request }).
  const refreshedCookies = await refreshSessionCookies(request);

  // Without a saved locale cookie, default to French instead of Accept-Language
  // so "/" redirects to "/fr" on first visit.
  const i18nRequest = request.cookies.has("NEXT_LOCALE")
    ? request
    : (() => {
        const headers = new Headers(request.headers);
        headers.set("accept-language", routing.defaultLocale);
        return new NextRequest(request, { headers });
      })();

  const i18nResponse = handleI18nRouting(i18nRequest);

  for (const { name, value, options } of refreshedCookies) {
    i18nResponse.cookies.set(name, value, options);
  }

  const isPortalPath = /^\/(?:(?:fr|en|ar)\/)?portal(?:\/|$)/.test(request.nextUrl.pathname);
  if (isPortalPath) {
    i18nResponse.headers.set("Cache-Control", "no-store");
    i18nResponse.headers.set("X-Robots-Tag", "noindex, nofollow");
  }

  return i18nResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|_vercel|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
