import "server-only";

import type { AuthRepository, StoredAccount } from "../db/repositories/auth.repository";
import { RefreshRejectedError, type SekankoClient } from "./sekanko-oidc";

export const SEKANKO_PROVIDER_ID = "sekanko";

/** Refresh slightly before expiry, so a token never runs out between the check and its use. */
export const REFRESH_MARGIN_MS = 60_000;

export type AccountAccess =
  | { status: "active"; roles: string[] }
  /** SekankoAuth refused the account (signed out elsewhere, disabled, role lost): every session is gone. */
  | { status: "revoked" }
  /** SekankoAuth could not be asked; the user stays signed in, but without any role until it answers. */
  | { status: "unavailable" };

type Deps = {
  repository: Pick<
    AuthRepository,
    "findAccountByUser" | "replaceTokens" | "clearTokens" | "deleteSessionsOfUser"
  >;
  client: Pick<SekankoClient, "refresh" | "verifyAccessToken">;
  now?: () => Date;
};

const REVOKED: AccountAccess = { status: "revoked" };
const UNAVAILABLE: AccountAccess = { status: "unavailable" };

// One refresh per account at a time in this process: refresh tokens are single-use.
const inFlight = new Map<string, Promise<AccountAccess>>();

/**
 * The roles of the user, refreshed at SekankoAuth once the last verified access token expires
 * (every 15 minutes there), so a revoked account or role stops working within that window.
 */
export async function resolveAccountAccess(userId: string, deps: Deps): Promise<AccountAccess> {
  const now = deps.now?.() ?? new Date();
  const account = await deps.repository.findAccountByUser(userId, SEKANKO_PROVIDER_ID);
  if (!account?.refreshToken) {
    return REVOKED;
  }
  if (isFresh(account, now)) {
    return { status: "active", roles: account.roles };
  }

  let pending = inFlight.get(account.id);
  if (!pending) {
    pending = refreshAccount(account, account.refreshToken, deps).finally(() => inFlight.delete(account.id));
    inFlight.set(account.id, pending);
  }
  return pending;
}

function isFresh(account: StoredAccount, now: Date): boolean {
  return account.accessExpiresAt !== null && account.accessExpiresAt.getTime() - REFRESH_MARGIN_MS > now.getTime();
}

async function refreshAccount(account: StoredAccount, usedRefreshToken: string, deps: Deps): Promise<AccountAccess> {
  const { repository, client } = deps;

  let tokens;
  try {
    tokens = await client.refresh(usedRefreshToken);
  } catch (error) {
    if (error instanceof RefreshRejectedError) {
      // Another instance may have rotated the token first; its tokens are then the valid ones.
      const latest = await repository.findAccountByUser(account.userId, SEKANKO_PROVIDER_ID);
      if (latest?.refreshToken && latest.refreshToken !== usedRefreshToken) {
        return { status: "active", roles: latest.roles };
      }
      await revoke(account, deps);
      return REVOKED;
    }
    console.error("Could not refresh SekankoAuth tokens", error);
    return UNAVAILABLE;
  }

  let claims;
  try {
    claims = await client.verifyAccessToken(tokens.access_token);
  } catch (error) {
    console.error("SekankoAuth returned an access token that failed verification", error);
    await revoke(account, deps);
    return REVOKED;
  }
  if (claims.sub !== account.providerAccountId) {
    console.error("SekankoAuth returned an access token for another subject");
    await revoke(account, deps);
    return REVOKED;
  }

  const stored = await repository.replaceTokens(account.id, usedRefreshToken, {
    login: claims.login,
    roles: claims.roles,
    refreshToken: tokens.refresh_token ?? usedRefreshToken,
    idToken: tokens.id_token ?? account.idToken,
    accessExpiresAt: new Date(claims.exp * 1000),
  });
  if (!stored) {
    const latest = await repository.findAccountByUser(account.userId, SEKANKO_PROVIDER_ID);
    return latest?.refreshToken ? { status: "active", roles: latest.roles } : REVOKED;
  }
  return { status: "active", roles: claims.roles };
}

async function revoke(account: StoredAccount, { repository }: Deps): Promise<void> {
  await repository.clearTokens(account.id);
  await repository.deleteSessionsOfUser(account.userId);
}
