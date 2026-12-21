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
  return normalizeIp(forwarded || headers.get("x-real-ip")?.trim() || "") || "unknown";
}

/**
 * One IPv6 subscriber controls a whole /64, so keying on the full address lets a client dodge the limit by
 * cycling addresses. IPv6 becomes its /64 prefix and IPv4-mapped IPv6 becomes the IPv4 address.
 */
function normalizeIp(ip: string): string {
  const address = ip.replace(/^\[|\]$/g, "").split("%")[0]!.toLowerCase();
  if (!address.includes(":")) return address;

  const mapped = /^(?:0{0,4}:){5}ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(address) ?? /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(address);
  if (mapped) return mapped[1]!;
  const mappedHex = /^(?:(?:0{1,4}:){5}|::)ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(address);
  if (mappedHex) {
    const high = parseInt(mappedHex[1]!, 16);
    const low = parseInt(mappedHex[2]!, 16);
    return `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;
  }

  const groups = expandIpv6(address);
  return groups ? `${groups.slice(0, 4).join(":")}::/64` : address;
}

function expandIpv6(address: string): string[] | null {
  const halves = address.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill("0"), ...tail];
  if (groups.some((group) => !/^[0-9a-f]{1,4}$/.test(group))) return null;
  return groups.map((group) => group.replace(/^0+(?=.)/, ""));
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
