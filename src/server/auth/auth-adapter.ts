import "server-only";

import type { Account } from "next-auth";
import type { Adapter, AdapterUser } from "next-auth/adapters";

import type { AuthRepository, ProviderTokens, StoredUser } from "../db/repositories/auth.repository";
import type { AccessTokenClaims } from "./sekanko-oidc";

const VERIFIED_LOGIN = "hoidle_login";
const VERIFIED_ROLES = "hoidle_roles";
const VERIFIED_EXPIRES_AT = "hoidle_access_expires_at";

/**
 * Called from the `signIn` callback with the claims of the verified access token. Auth.js passes the same
 * account object on to `events.signIn`, and through the provider's `account()` hook (which must keep these
 * fields) to `linkAccount`; both store only what was verified here.
 */
export function markAccountVerified(account: Account, claims: AccessTokenClaims): void {
  Object.assign(account, {
    [VERIFIED_LOGIN]: claims.login,
    [VERIFIED_ROLES]: claims.roles,
    [VERIFIED_EXPIRES_AT]: claims.exp,
  });}

export function verifiedTokensOf(account: Account): ProviderTokens {
  const login = account[VERIFIED_LOGIN];
  const roles = account[VERIFIED_ROLES];
  const expiresAt = account[VERIFIED_EXPIRES_AT];
  if (typeof login !== "string" || !Array.isArray(roles) || typeof expiresAt !== "number") {
    throw new Error("Refusing to store an account whose access token was not verified");
  }
  return {
    login,
    roles: roles.filter((role): role is string => typeof role === "string"),
    refreshToken: account.refresh_token ?? null,
    idToken: account.id_token ?? null,
    accessExpiresAt: new Date(expiresAt * 1000),
  };
}

// Auth.js types every user with an e-mail, but Hoidle requests no e-mail scope and stores none.
function toAdapterUser(user: StoredUser): AdapterUser {
  return { id: user.id, name: user.name, image: user.image, email: "", emailVerified: null };
}

/**
 * Auth.js adapter over the Mongoose models: OAuth accounts and database sessions only
 * (no e-mail sign-in, so no verification tokens and no lookup by e-mail).
 */
export function createAuthAdapter(repository: AuthRepository): Adapter {
  return {
    async createUser(user) {
      const created = await repository.createUser({ name: user.name ?? null, image: user.image ?? null });
      return toAdapterUser(created);
    },

    async getUser(id) {
      const user = await repository.findUser(id);
      return user && toAdapterUser(user);
    },

    async getUserByEmail() {
      return null;
    },

    async getUserByAccount({ provider, providerAccountId }) {
      const user = await repository.findUserByAccount({ provider, providerAccountId });
      return user && toAdapterUser(user);
    },

    async updateUser({ id, name, image }) {
      const updated = await repository.updateUser(id, {
        ...(name !== undefined && { name }),
        ...(image !== undefined && { image }),
      });
      if (!updated) throw new Error(`User ${id} does not exist`);
      return toAdapterUser(updated);
    },

    async linkAccount(account) {
      await repository.linkAccount({
        userId: account.userId,
        provider: account.provider,
        providerAccountId: account.providerAccountId,
        tokens: verifiedTokensOf(account),
      });
    },

    async createSession({ sessionToken, userId, expires }) {
      await repository.createSession(sessionToken, { userId, expires });
      return { sessionToken, userId, expires };
    },

    async getSessionAndUser(sessionToken) {
      const found = await repository.findSessionAndUser(sessionToken);
      if (!found) return null;
      return {
        session: { sessionToken, userId: found.session.userId, expires: found.session.expires },
        user: toAdapterUser(found.user),
      };
    },

    async updateSession({ sessionToken, expires }) {
      if (!expires) return null;
      const session = await repository.updateSessionExpiry(sessionToken, expires);
      return session && { sessionToken, ...session };
    },

    async deleteSession(sessionToken) {
      await repository.deleteSession(sessionToken);
    },
  };
}
