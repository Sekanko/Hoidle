import "server-only";

import { decodeProtectedHeader, jwtVerify, type JWTVerifyGetKey } from "jose";

/** The event SekankoAuth puts in a Security Event Token when an account is deleted. */
export const ACCOUNT_DELETED_EVENT = "https://schemas.sekankodev.pl/secevent/account-deleted";

const SET_TYPE = "secevent+jwt";

export class AccountDeletionRejected extends Error {
  constructor(reason: string) {
    super(`Rejected account deletion event: ${reason}`);
    this.name = "AccountDeletionRejected";
  }
}

/**
 * A signed Security Event Token (RFC 8417) for one deleted account.
 * An access token or ID token signed by the same key is not accepted: the header type must be
 * `secevent+jwt`, `events` must name this deletion, and a `nonce` claim is refused.
 */
export async function verifyAccountDeletionSet(
  token: string,
  options: { issuer: string; audience: string; keys: JWTVerifyGetKey },
): Promise<{ subject: string; jti: string }> {
  const header = decodeProtectedHeader(token);
  if (header.typ !== SET_TYPE) {
    throw new AccountDeletionRejected("the token is not a security event");
  }

  const { payload } = await jwtVerify(token, options.keys, {
    issuer: options.issuer,
    audience: options.audience,
    algorithms: ["RS256"],
    typ: SET_TYPE,
  });

  if ("nonce" in payload) {
    throw new AccountDeletionRejected("a security event must not carry a nonce");
  }
  if (!hasAccountDeletedEvent(payload.events)) {
    throw new AccountDeletionRejected("the token does not report an account deletion");
  }
  if (typeof payload.sub !== "string" || payload.sub.length === 0) {
    throw new AccountDeletionRejected("the token has no subject");
  }
  if (typeof payload.jti !== "string" || payload.jti.length === 0) {
    throw new AccountDeletionRejected("the token has no id");
  }
  return { subject: payload.sub, jti: payload.jti };
}

function hasAccountDeletedEvent(events: unknown): boolean {
  return typeof events === "object" && events !== null && !Array.isArray(events) && ACCOUNT_DELETED_EVENT in events;
}
