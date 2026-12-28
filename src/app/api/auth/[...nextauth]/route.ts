import type { NextRequest } from "next/server";

import { handlers } from "@/server/auth/auth";
import { enforceRateLimit, RATE_LIMITS } from "@/server/rate-limit";

/** Auth.js buffers the whole body itself; its forms carry only a CSRF token and a return address. */
const MAX_BODY_BYTES = 16_384;

export function GET(request: NextRequest) {
  return enforceRateLimit(request, RATE_LIMITS.auth) ?? handlers.GET(request);
}

export function POST(request: NextRequest) {
  const limited = enforceRateLimit(request, RATE_LIMITS.auth);
  if (limited) return limited;
  if (request.headers.has("transfer-encoding")) return new Response(null, { status: 411 });
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) return new Response(null, { status: 413 });
  return handlers.POST(request);
}
