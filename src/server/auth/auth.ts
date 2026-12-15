import "server-only";

import NextAuth from "next-auth";

import { createMongoAuthRepository } from "../db/repositories/auth.repository";
import { getServerEnv } from "../env";
import { SEKANKO_PROVIDER_ID } from "./account-access.service";
import { createAuthAdapter, markAccountVerified, verifiedTokensOf } from "./auth-adapter";
import { createSekankoClient, readSekankoConfig } from "./sekanko-oidc";
import { profileToUser, type SekankoProfile, sekankoProvider } from "./sekanko-provider";

/** As long as SekankoAuth keeps an unused refresh token alive. */
export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

// Lazy, so the build and prerendering never need the auth environment.
export const { handlers, auth, signIn, signOut } = NextAuth(() => {
  const config = readSekankoConfig();
  const repository = createMongoAuthRepository();
  const client = createSekankoClient(config);

  return {
    secret: getServerEnv("AUTH_SECRET"),
    adapter: createAuthAdapter(repository),
    session: { strategy: "database", maxAge: SESSION_MAX_AGE_SECONDS, updateAge: 24 * 60 * 60 },
    providers: [sekankoProvider(config)],
    pages: { signIn: "/login", error: "/login" },
    callbacks: {
      async signIn({ account }) {
        if (account?.provider !== SEKANKO_PROVIDER_ID || !account.access_token) {
          return false;
        }
        try {
          const claims = await client.verifyAccessToken(account.access_token);
          if (claims.sub !== account.providerAccountId) {
            console.error("SekankoAuth access token and ID token name different subjects");
            return false;
          }
          markAccountVerified(account, claims);
          return true;
        } catch (error) {
          console.error("SekankoAuth access token failed verification at sign-in", error);
          return false;
        }
      },
      session({ session, user }) {
        return { expires: session.expires, user: { id: user.id, name: user.name, image: user.image } };
      },
    },
    events: {
      // Auth.js stores tokens only when it links a new account, so returning users get theirs here.
      async signIn({ user, account, profile, isNewUser }) {
        if (isNewUser || !account || !user.id) return;
        const previous = await repository.findAccountByUser(user.id, account.provider);
        const tokens = verifiedTokensOf(account);
        await repository.saveSignInTokens(
          { provider: account.provider, providerAccountId: account.providerAccountId },
          tokens,
        );
        if (profile) {
          await repository.updateUser(user.id, profileToUser(profile as SekankoProfile));
        }
        // The replaced token would otherwise stay usable at SekankoAuth until it expires.
        if (previous?.refreshToken && previous.refreshToken !== tokens.refreshToken) {
          await client.revokeRefreshToken(previous.refreshToken).catch((error: unknown) => {
            console.error("Could not revoke the replaced SekankoAuth refresh token", error);
          });
        }
      },
    },
  };
});
