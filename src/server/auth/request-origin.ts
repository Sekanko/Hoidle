import "server-only";

import { headers } from "next/headers";

import { getServerEnv } from "../env";

/**
 * The public origin of the app, used to build SekankoAuth's post-logout address. `AUTH_URL` wins, so
 * a forged forwarded host cannot steer the redirect; production refuses to guess without it. Outside
 * production it falls back to the origin the browser used, as seen behind a reverse proxy.
 */
export async function requestOrigin(): Promise<string> {
  const configured = getServerEnv("AUTH_URL");
  if (configured) return new URL(configured).origin;
  if (process.env.NODE_ENV === "production") {
    throw new Error("Cannot determine the public origin: AUTH_URL is not set");
  }

  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  if (!host) {
    throw new Error("Cannot determine the request origin: no Host header");
  }
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  return `${protocol.split(",")[0].trim()}://${host.split(",")[0].trim()}`;
}
