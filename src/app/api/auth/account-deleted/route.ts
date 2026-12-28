import { eraseDeletedAccount } from "@/server/auth/erase-deleted-account";
import { createSekankoClient } from "@/server/auth/sekanko-oidc";
import {
  markSecurityEventProcessed,
  wasSecurityEventProcessed,
} from "@/server/db/repositories/security-event.repository";
import { enforceRateLimit, RATE_LIMITS } from "@/server/rate-limit";
import { readLimitedText } from "@/server/request-guards";

const SECEVENT = "application/secevent+jwt";
const MAX_TOKEN_LENGTH = 20_000;

/** Receives SekankoAuth's push notice that an account was deleted (RFC 8935). */
export async function POST(request: Request): Promise<Response> {
  const limited = enforceRateLimit(request, RATE_LIMITS.accountDeleted);
  if (limited) return limited;

  if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== SECEVENT) {
    return reject(415);
  }
  const token = await readLimitedText(request, MAX_TOKEN_LENGTH).catch(() => null);
  if (!token) {
    return reject(400);
  }

  let subject: string;
  let jti: string;
  try {
    ({ subject, jti } = await createSekankoClient().verifyAccountDeletion(token));
  } catch (error) {
    console.error("Rejected an account deletion notice", error);
    return reject(401);
  }

  try {
    // Erasing is idempotent, so a replayed notice gets the same answer without being processed again.
    if (!(await wasSecurityEventProcessed(jti))) {
      await eraseDeletedAccount(subject);
      await markSecurityEventProcessed(jti);
    }
  } catch (error) {
    console.error("Could not erase a deleted account", error);
    return reject(500);
  }
  return new Response(null, { status: 202, headers: { "cache-control": "no-store" } });
}

function reject(status: number): Response {
  return new Response(null, { status, headers: { "cache-control": "no-store" } });
}
