import { type NextRequest, NextResponse } from "next/server";

/** Auth.js names the cookie with the `__Secure-` prefix when served over https. */
export const SESSION_COOKIE_NAMES = ["authjs.session-token", "__Secure-authjs.session-token"] as const;

/**
 * Optimistic gate only: sends visitors without a session cookie to sign in before admin routes render.
 * Whether the cookie is valid and the user is an admin is decided by `requireAdmin()` on the server.
 */
export function proxy(request: NextRequest) {
  if (SESSION_COOKIE_NAMES.some((name) => request.cookies.has(name))) {
    return NextResponse.next();
  }

  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: "UNAUTHENTICATED", message: "Sign in to continue." },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const login = new URL("/login", request.url);
  login.searchParams.set("callbackUrl", `${pathname}${search}`);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*"],
};
