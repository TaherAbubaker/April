import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { refreshSession } from "@/lib/supabase/proxy-session";

const PUBLIC_PATHS = ["/login", "/register", "/setup"];

function redirectTo(request: NextRequest, pathname: string) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  return NextResponse.redirect(url);
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Not configured yet: send everything to the setup guide.
  if (!isSupabaseConfigured) {
    return pathname === "/setup" ? NextResponse.next() : redirectTo(request, "/setup");
  }

  const { response, user } = await refreshSession(request);
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (!user && !isPublic) return redirectTo(request, "/login");
  if (user && (pathname === "/login" || pathname === "/register" || pathname === "/")) {
    return redirectTo(request, "/home");
  }
  if (pathname === "/setup") return redirectTo(request, user ? "/home" : "/login");

  return response();
}

export const config = {
  // Everything except Next internals and static files.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)"],
};
