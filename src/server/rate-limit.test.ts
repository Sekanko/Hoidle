// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";

import { clientIp, createRateLimiter, enforceRateLimit, resetRateLimitersForTests } from "./rate-limit";

describe("createRateLimiter", () => {
  it("allows up to the limit and then reports when to retry", () => {
    const limiter = createRateLimiter({ limit: 2, windowMs: 60_000 });

    expect(limiter.check("a", 0)).toEqual({ allowed: true });
    expect(limiter.check("a", 1_000)).toEqual({ allowed: true });
    expect(limiter.check("a", 10_000)).toEqual({ allowed: false, retryAfterSeconds: 50 });
  });

  it("counts clients separately and starts a new window after the old one ends", () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 1_000 });

    expect(limiter.check("a", 0).allowed).toBe(true);
    expect(limiter.check("b", 0).allowed).toBe(true);
    expect(limiter.check("a", 500).allowed).toBe(false);
    expect(limiter.check("a", 1_000).allowed).toBe(true);
  });

  it("keeps its memory bounded under a flood of distinct keys", () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 60_000 });

    for (let i = 0; i < 25_000; i += 1) limiter.check(`ip-${i}`, i);

    expect(limiter.size).toBeLessThanOrEqual(10_000);
  });
});

describe("clientIp", () => {
  it("uses the first X-Forwarded-For hop, then X-Real-IP, then unknown", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1", "x-real-ip": "1.1.1.1" }))).toBe("203.0.113.7");
    expect(clientIp(new Headers({ "x-real-ip": "1.1.1.1" }))).toBe("1.1.1.1");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});

describe("enforceRateLimit", () => {
  beforeEach(() => resetRateLimitersForTests());

  it("answers 429 with Retry-After once the rule is exceeded", async () => {
    const rule = { name: "test", limit: 1, windowMs: 60_000 };
    const request = new Request("http://localhost/x", { headers: { "x-forwarded-for": "203.0.113.7" } });

    expect(enforceRateLimit(request, rule)).toBeNull();
    const blocked = enforceRateLimit(request, rule);

    expect(blocked?.status).toBe(429);
    expect(Number(blocked?.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(blocked?.headers.get("cache-control")).toBe("no-store");
  });
});
