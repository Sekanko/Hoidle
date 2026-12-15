// @vitest-environment node
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";

import { requestOrigin } from "./request-origin";

vi.mock("next/headers", () => ({ headers: vi.fn() }));

function withHeaders(values: Record<string, string>) {
  vi.mocked(headers).mockResolvedValue(new Headers(values) as never);
}

describe("requestOrigin", () => {
  it("uses the Host header over plain http for local development", async () => {
    withHeaders({ host: "localhost:3000" });

    await expect(requestOrigin()).resolves.toBe("http://localhost:3000");
  });

  it("assumes https for other hosts", async () => {
    withHeaders({ host: "hoidle.example" });

    await expect(requestOrigin()).resolves.toBe("https://hoidle.example");
  });

  it("prefers the first forwarded host and protocol set by a reverse proxy", async () => {
    withHeaders({ host: "app:3000", "x-forwarded-host": "hoidle.example, proxy", "x-forwarded-proto": "https, http" });

    await expect(requestOrigin()).resolves.toBe("https://hoidle.example");
  });

  it("fails without a host", async () => {
    withHeaders({});

    await expect(requestOrigin()).rejects.toThrow("no Host header");
  });
});
