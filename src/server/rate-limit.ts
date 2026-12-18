import "server-only";

export type RateLimitRule = { name: string; limit: number; windowMs: number };

export type RateLimitResult = { allowed: true } | { allowed: false; retryAfterSeconds: number };

/** Upper bound on tracked clients per limiter; the oldest windows are dropped first. */
const MAX_TRACKED_CLIENTS = 10_000;

type Window = { count: number; resetAt: number };

/**
 * Fixed-window counter per key, kept in memory. The app runs as one container, so no shared store is
 * needed; a restart resets the counters. The map is bounded so a flood of distinct keys cannot grow it.
 */
export function createRateLimiter({ limit, windowMs }: Pick<RateLimitRule, "limit" | "windowMs">) {
  const windows = new Map<string, Window>();

  return {
    check(key: string, now = Date.now()): RateLimitResult {
      const current = windows.get(key);
      if (!current || current.resetAt <= now) {
        if (windows.size >= MAX_TRACKED_CLIENTS) evict(windows, now);
        windows.delete(key); // re-insert so Map order follows window start
        windows.set(key, { count: 1, resetAt: now + windowMs });
        return { allowed: true };
      }
      if (current.count >= limit) {
        return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)) };
      }
      current.count += 1;
      return { allowed: true };
    },
    get size() {
      return windows.size;
    },
  };
}

function evict(windows: Map<string, Window>, now: number): void {
  for (const [key, window] of windows) {
    if (window.resetAt <= now) windows.delete(key);
  }
  // Still full of live windows: drop the oldest ones.
  for (const key of windows.keys()) {
    if (windows.size < MAX_TRACKED_CLIENTS) break;
    windows.delete(key);
  }
}

/**
 * The client address behind Caddy: the first hop of X-Forwarded-For, then X-Real-IP.
 * The app is reachable only through the proxy, which sets these headers itself.
 */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}

const limiters = new Map<string, ReturnType<typeof createRateLimiter>>();

/** Returns a 429 response when the caller is over the rule's limit, otherwise null. */
export function enforceRateLimit(request: Request, rule: RateLimitRule): Response | null {
  let limiter = limiters.get(rule.name);
  if (!limiter) {
    limiter = createRateLimiter(rule);
    limiters.set(rule.name, limiter);
  }
  const result = limiter.check(clientIp(request.headers));
  if (result.allowed) return null;
  return new Response("Too many requests. Try again shortly.", {
    status: 429,
    headers: {
      "Retry-After": String(result.retryAfterSeconds),
      "Cache-Control": "no-store",
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}

export function resetRateLimitersForTests(): void {
  limiters.clear();
}

export const RATE_LIMITS = {
  guess: { name: "guess", limit: 60, windowMs: 60_000 },
  clueImage: { name: "clue-image", limit: 30, windowMs: 60_000 },
  accountDeleted: { name: "account-deleted", limit: 120, windowMs: 60_000 },
  auth: { name: "auth", limit: 60, windowMs: 60_000 },
} as const satisfies Record<string, RateLimitRule>;
