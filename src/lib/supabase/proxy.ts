import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "./database.types";

export interface RefreshedCookie {
  name: string;
  value: string;
  options: CookieOptions;
}

export async function refreshSessionCookies(
  request: NextRequest,
): Promise<RefreshedCookie[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    return [];
  }

  const pendingCookies: RefreshedCookie[] = [];

  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          request.cookies.set(name, value);
          pendingCookies.push({ name, value, options });
        });
      },
    },
  });

  // getClaims() calls getSession() internally, refreshing expired tokens via refresh_token.
  await supabase.auth.getClaims();

  return pendingCookies;
}

export async function updateSession(request: NextRequest) {
  const pendingCookies = await refreshSessionCookies(request);
  const response = NextResponse.next({ request });

  for (const { name, value, options } of pendingCookies) {
    response.cookies.set(name, value, options);
  }

  return response;
}
