import "server-only";

import { headers } from "next/headers";

/**
 * The origin the browser used, as seen behind a reverse proxy. Only used to build SekankoAuth's
 * post-logout address, which SekankoAuth compares against the registered URIs anyway.
 */
export async function requestOrigin(): Promise<string> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  if (!host) {
    throw new Error("Cannot determine the request origin: no Host header");
  }
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  return `${protocol.split(",")[0].trim()}://${host.split(",")[0].trim()}`;
}
