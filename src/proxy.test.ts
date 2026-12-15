// @vitest-environment node
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { config, proxy } from "./proxy";

function request(path: string, cookie?: string) {
  return new NextRequest(new URL(path, "http://localhost:3000"), {
    headers: cookie ? { cookie } : undefined,
  });
}

describe("proxy", () => {
  it("only runs for admin pages and admin API routes", () => {
    expect(config.matcher).toEqual(["/admin/:path*", "/api/admin/:path*"]);
  });

  it.each(["authjs.session-token=abc", "__Secure-authjs.session-token=abc"])(
    "lets requests with a session cookie through (%s)",
    (cookie) => {
      const response = proxy(request("/admin/entities", cookie));

      expect(response.headers.get("x-middleware-next")).toBe("1");
    },
  );

  it("sends visitors without a session to sign in and back", () => {
    const response = proxy(request("/admin/entities?page=2"));

    expect(response.status).toBe(307);
    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("callbackUrl")).toBe("/admin/entities?page=2");
  });

  it("answers admin API calls without a session with 401 instead of a redirect", async () => {
    const response = proxy(request("/api/admin/entities"));

    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    await expect(response.json()).resolves.toMatchObject({ error: "UNAUTHENTICATED" });
  });

  it("ignores unrelated cookies", () => {
    expect(proxy(request("/admin", "hoidle=1; authjs.csrf-token=x")).status).toBe(307);
  });
});
