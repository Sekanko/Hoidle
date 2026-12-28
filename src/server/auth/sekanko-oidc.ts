import "server-only";

import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { z } from "zod";

import { verifyAccountDeletionSet } from "./account-deletion-event";
import { getServerEnv } from "../env";

export type SekankoConfig = {
  issuer: string;
  clientId: string;
  clientSecret: string;
};

export function readSekankoConfig(): SekankoConfig {
  return {
    issuer: getServerEnv("AUTH_SEKANKO_ISSUER"),
    clientId: getServerEnv("AUTH_SEKANKO_ID"),
    clientSecret: getServerEnv("AUTH_SEKANKO_SECRET"),
  };
}

const metadataSchema = z.object({
  issuer: z.string(),
  token_endpoint: z.url(),
  jwks_uri: z.url(),
  end_session_endpoint: z.url().optional(),
  revocation_endpoint: z.url().optional(),
});

export type SekankoMetadata = z.infer<typeof metadataSchema>;

/** Claims SekankoAuth puts into user access tokens (see its UserClaimsTokenCustomizer). */
const accessTokenClaimsSchema = z.object({
  sub: z.string().min(1),
  login: z.string().min(1),
  roles: z.array(z.string()),
  exp: z.number().int(),
});

export type AccessTokenClaims = z.infer<typeof accessTokenClaimsSchema>;

const tokenResponseSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1).optional(),
  id_token: z.string().min(1).optional(),
});

export type RefreshedTokens = z.infer<typeof tokenResponseSchema>;

/**
 * The refresh token was refused for good (revoked, expired, account disabled, role lost, e-mail verification
 * overdue): SekankoAuth answers all of these with `invalid_grant`, and retrying cannot help.
 */
export class RefreshRejectedError extends Error {
  constructor(description: string | undefined) {
    super(`SekankoAuth refused the refresh token${description ? `: ${description}` : ""}`);
    this.name = "RefreshRejectedError";
  }
}

export type SekankoClient = {
  verifyAccessToken(accessToken: string): Promise<AccessTokenClaims>;
  refresh(refreshToken: string): Promise<RefreshedTokens>;
  /** RFC 7009: SekankoAuth answers 200 for unknown tokens too, so only transport errors reject. */
  revokeRefreshToken(refreshToken: string): Promise<void>;
  endSessionUrl(params: { idToken: string; postLogoutRedirectUri: string }): Promise<string | null>;
  /** Verifies a pushed account-deletion Security Event Token against this client's issuer and id. */
  verifyAccountDeletion(token: string): Promise<{ subject: string; jti: string }>;
};

type Deps = {
  fetchImpl?: typeof fetch;
  /** Replaces the remote JWKS of the issuer, for tests. */
  keys?: JWTVerifyGetKey;
};

/** Signed-in requests wait for SekankoAuth when roles need a refresh, so an answer must not take forever. */
const REQUEST_TIMEOUT_MS = 10_000;

const metadataCache = new Map<string, Promise<SekankoMetadata>>();
const jwksCache = new Map<string, JWTVerifyGetKey>();

export function createSekankoClient(
  config: SekankoConfig = readSekankoConfig(),
  { fetchImpl = fetch, keys }: Deps = {},
): SekankoClient {
  const metadata = () => loadMetadata(config.issuer, fetchImpl);

  const postForm = (endpoint: string, form: Record<string, string>) =>
    fetchImpl(endpoint, {
      method: "POST",
      headers: {
        authorization: basicAuth(config.clientId, config.clientSecret),
        "content-type": "application/x-www-form-urlencoded",
        accept: "application/json",
      },
      body: new URLSearchParams(form),
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

  async function signingKeys(): Promise<JWTVerifyGetKey> {
    if (keys) return keys;
    const { jwks_uri } = await metadata();
    let remote = jwksCache.get(jwks_uri);
    if (!remote) {
      remote = createRemoteJWKSet(new URL(jwks_uri));
      jwksCache.set(jwks_uri, remote);
    }
    return remote;
  }

  return {
    async verifyAccessToken(accessToken) {
      const { payload } = await jwtVerify(accessToken, await signingKeys(), {
        issuer: config.issuer,
        audience: config.clientId,
        algorithms: ["RS256"],
      });
      return accessTokenClaimsSchema.parse(payload);
    },

    async refresh(refreshToken) {
      const { token_endpoint } = await metadata();
      const response = await postForm(token_endpoint, { grant_type: "refresh_token", refresh_token: refreshToken });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const error = z.object({ error: z.string(), error_description: z.string().optional() }).safeParse(body);
        if (response.status === 400 && error.success && error.data.error === "invalid_grant") {
          throw new RefreshRejectedError(error.data.error_description);
        }
        throw new Error(`SekankoAuth token endpoint answered ${response.status}`);
      }
      return tokenResponseSchema.parse(body);
    },

    async revokeRefreshToken(refreshToken) {
      const { revocation_endpoint } = await metadata();
      if (!revocation_endpoint) return;
      const response = await postForm(revocation_endpoint, { token: refreshToken, token_type_hint: "refresh_token" });
      if (!response.ok) {
        throw new Error(`SekankoAuth revocation endpoint answered ${response.status}`);
      }
    },

    async verifyAccountDeletion(token) {
      return verifyAccountDeletionSet(token, {
        issuer: config.issuer,
        audience: config.clientId,
        keys: await signingKeys(),
      });
    },

    async endSessionUrl({ idToken, postLogoutRedirectUri }) {
      const { end_session_endpoint } = await metadata();
      if (!end_session_endpoint) return null;
      const url = new URL(end_session_endpoint);
      url.searchParams.set("id_token_hint", idToken);
      url.searchParams.set("client_id", config.clientId);
      url.searchParams.set("post_logout_redirect_uri", postLogoutRedirectUri);
      return url.toString();
    },
  };
}

function loadMetadata(issuer: string, fetchImpl: typeof fetch): Promise<SekankoMetadata> {
  let cached = metadataCache.get(issuer);
  if (!cached) {
    cached = fetchMetadata(issuer, fetchImpl).catch((error: unknown) => {
      metadataCache.delete(issuer);
      throw error;
    });
    metadataCache.set(issuer, cached);
  }
  return cached;
}

async function fetchMetadata(issuer: string, fetchImpl: typeof fetch): Promise<SekankoMetadata> {
  const url = new URL(".well-known/openid-configuration", issuer.endsWith("/") ? issuer : `${issuer}/`);
  const response = await fetchImpl(url, { cache: "no-store", signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (!response.ok) {
    throw new Error(`SekankoAuth discovery answered ${response.status}`);
  }
  const metadata = metadataSchema.parse(await response.json());
  if (metadata.issuer !== issuer) {
    throw new Error(`SekankoAuth advertises issuer ${metadata.issuer}, expected ${issuer}`);
  }
  return metadata;
}

/** RFC 6749 2.3.1: both parts are form-urlencoded before being joined and base64-encoded. */
function basicAuth(clientId: string, clientSecret: string): string {
  const encode = (value: string) => new URLSearchParams({ v: value }).toString().slice(2);
  return `Basic ${Buffer.from(`${encode(clientId)}:${encode(clientSecret)}`).toString("base64")}`;
}

export function clearSekankoCaches(): void {
  metadataCache.clear();
  jwksCache.clear();
}
