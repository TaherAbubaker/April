import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "@/lib/env";

/**
 * Refreshes the Supabase auth cookies for this request and reports whether a user is signed in.
 * Used by src/proxy.ts. Must return the response it builds so refreshed cookies reach the browser.
 */
export async function refreshSession(request: NextRequest) {
  const { url, key } = getSupabaseEnv();
  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // getUser() validates the token with Supabase's auth server, unlike getSession().
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return { response: () => response, user };
}
