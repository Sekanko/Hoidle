import "server-only";

import type { OIDCConfig } from "next-auth/providers";

import { safeAvatarUrl } from "@/shared/avatar-url";

import { SEKANKO_PROVIDER_ID } from "./account-access.service";
import type { SekankoConfig } from "./sekanko-oidc";

/** Claims of SekankoAuth's /userinfo for the `profile` scope. */
export type SekankoProfile = {
  sub: string;
  preferred_username?: string;
  name?: string;
  nickname?: string;
  picture?: string;
};

export function profileToUser(profile: SekankoProfile): { name: string | null; image: string | null } {
  return {
    name: profile.nickname || profile.name || profile.preferred_username || null,
    image: safeAvatarUrl(profile.picture),
  };
}

export function sekankoProvider(config: SekankoConfig): OIDCConfig<SekankoProfile> {
  return {
    id: SEKANKO_PROVIDER_ID,
    name: "Sekanko",
    type: "oidc",
    issuer: config.issuer,
    clientId: config.clientId,
    clientSecret: config.clientSecret,
    authorization: { params: { scope: "openid profile" } },
    checks: ["pkce", "state", "nonce"],
    // The ID token carries only `sub`; name and avatar come from /userinfo.
    idToken: false,
    profile: (profile) => ({ id: profile.sub, ...profileToUser(profile) }),
    // The default hook keeps only standard token fields and would drop what markAccountVerified added.
    account: (tokens) => tokens,
  };
}
