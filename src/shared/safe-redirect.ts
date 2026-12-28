const PLACEHOLDER_ORIGIN = "http://hoidle.invalid";

/**
 * A same-origin path to return to after signing in, or `fallback`. Anything that could leave the site
 * (absolute URLs, protocol-relative `//host`, backslash tricks) is refused, as are auth routes that would loop.
 */
export function safeRedirectPath(value: unknown, fallback = "/"): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return fallback;
  }
  let url: URL;
  try {
    url = new URL(value, PLACEHOLDER_ORIGIN);
  } catch {
    return fallback;
  }
  if (url.origin !== PLACEHOLDER_ORIGIN || url.pathname === "/login" || url.pathname.startsWith("/api/auth")) {
    return fallback;
  }
  // Resolving dot segments can create a new leading "//": "/.//host" becomes "//host".
  if (url.pathname.startsWith("//")) return fallback;
  return `${url.pathname}${url.search}${url.hash}`;
}
