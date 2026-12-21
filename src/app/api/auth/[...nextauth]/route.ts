import type { NextRequest } from "next/server";

import { handlers } from "@/server/auth/auth";
import { enforceRateLimit, RATE_LIMITS } from "@/server/rate-limit";

export function GET(request: NextRequest) {
  return enforceRateLimit(request, RATE_LIMITS.auth) ?? handlers.GET(request);
}

export function POST(request: NextRequest) {
  return enforceRateLimit(request, RATE_LIMITS.auth) ?? handlers.POST(request);
}
