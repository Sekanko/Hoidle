// @vitest-environment node
import { createLocalJWKSet, exportJWK, generateKeyPair, type JWTPayload, SignJWT } from "jose";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { clearSekankoCaches, createSekankoClient, RefreshRejectedError, type SekankoConfig } from "./sekanko-oidc";

const CONFIG: SekankoConfig = { issuer: "http://localhost:8080", clientId: "hoi4dle", clientSecret: "s3cr:et/+" };
const METADATA = {
  issuer: CONFIG.issuer,
  token_endpoint: "http://localhost:8080/oauth2/token",
  jwks_uri: "http://localhost:8080/oauth2/jwks",
  end_session_endpoint: "http://localhost:8080/connect/logout",
  revocation_endpoint: "http://localhost:8080/oauth2/revoke",
};

let signingKey: CryptoKey;
let keys: ReturnType<typeof createLocalJWKSet>;
let foreignKey: CryptoKey;

beforeAll(async () => {
  const pair = await generateKeyPair("RS256");
  signingKey = pair.privateKey;
  keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), kid: "k1", alg: "RS256" }] });
  foreignKey = (await generateKeyPair("RS256")).privateKey;
});

beforeEach(() => {
  clearSekankoCaches();
});

function accessToken(claims: JWTPayload = {}, { key = signingKey, expiresIn = "15m" } = {}) {
  return new SignJWT({
    sub: "cc3e7395-e2f8-4b56-8ceb-87b776cf73ee",
    iss: CONFIG.issuer,
    aud: ["hoi4dle"],
    login: "sekanko",
    roles: ["ROLE_USER"],
    ...claims,
  })
    .setProtectedHeader({ alg: "RS256", kid: "k1" })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(key);
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

/** Serves discovery, then hands every other request to `handler`. */
function fakeFetch(handler: (url: string, init?: RequestInit) => Response = () => json({}), metadata: object = METADATA) {
  return vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = input.toString();
    return url.endsWith("/.well-known/openid-configuration") ? json(metadata) : handler(url, init);
  });
}

describe("verifyAccessToken", () => {
  it("returns the SekankoAuth claims of a valid token", async () => {
    const client = createSekankoClient(CONFIG, { fetchImpl: fakeFetch(), keys });

    const claims = await client.verifyAccessToken(await accessToken({ roles: ["ROLE_USER", "ROLE_HOIDLE_ADMIN"] }));

    expect(claims).toMatchObject({
      sub: "cc3e7395-e2f8-4b56-8ceb-87b776cf73ee",
      login: "sekanko",
      roles: ["ROLE_USER", "ROLE_HOIDLE_ADMIN"],
    });
    expect(claims.exp).toBeGreaterThan(Date.now() / 1000);
  });

  it.each([
    ["another issuer", { iss: "http://evil.example" }],
    ["another audience", { aud: ["other-app"] }],
  ])("rejects a token for %s", async (_, claims) => {
    const client = createSekankoClient(CONFIG, { fetchImpl: fakeFetch(), keys });

    await expect(client.verifyAccessToken(await accessToken(claims))).rejects.toThrow();
  });

  it("rejects an expired token", async () => {
    const client = createSekankoClient(CONFIG, { fetchImpl: fakeFetch(), keys });

    await expect(client.verifyAccessToken(await accessToken({}, { expiresIn: "-1m" }))).rejects.toThrow();
  });

  it("rejects a token signed with another key", async () => {
    const client = createSekankoClient(CONFIG, { fetchImpl: fakeFetch(), keys });

    await expect(client.verifyAccessToken(await accessToken({}, { key: foreignKey }))).rejects.toThrow();
  });

  it("rejects a token without the user claims (e.g. a client_credentials token)", async () => {
    const client = createSekankoClient(CONFIG, { fetchImpl: fakeFetch(), keys });

    await expect(client.verifyAccessToken(await accessToken({ login: undefined, roles: undefined }))).rejects.toThrow();
  });
});

describe("refresh", () => {
  it("posts the refresh token with form-encoded HTTP Basic client credentials", async () => {
    const fetchImpl = fakeFetch(() => json({ access_token: "at", refresh_token: "rt-2", id_token: "id-2" }));
    const client = createSekankoClient(CONFIG, { fetchImpl, keys });

    await expect(client.refresh("rt-1")).resolves.toEqual({ access_token: "at", refresh_token: "rt-2", id_token: "id-2" });

    const [url, init] = fetchImpl.mock.calls[1];
    expect(url).toBe(METADATA.token_endpoint);
    expect(init?.method).toBe("POST");
    const credentials = Buffer.from(String(new Headers(init?.headers).get("authorization")).slice(6), "base64").toString();
    expect(credentials).toBe("hoi4dle:s3cr%3Aet%2F%2B");
    expect(Object.fromEntries(init?.body as URLSearchParams)).toEqual({
      grant_type: "refresh_token",
      refresh_token: "rt-1",
    });
  });

  it("reports invalid_grant as a permanent refusal", async () => {
    const client = createSekankoClient(CONFIG, {
      fetchImpl: fakeFetch(() => json({ error: "invalid_grant", error_description: "Account is disabled" }, 400)),
      keys,
    });

    const error = await client.refresh("rt-1").catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(RefreshRejectedError);
    expect((error as Error).message).toContain("Account is disabled");
  });

  it.each([
    ["a server error", () => json({ error: "server_error" }, 500)],
    ["another OAuth error", () => json({ error: "invalid_client" }, 401)],
    ["a non-JSON error page", () => new Response("<html>Bad gateway</html>", { status: 502 })],
  ])("treats %s as transient", async (_, respond) => {
    const client = createSekankoClient(CONFIG, { fetchImpl: fakeFetch(respond), keys });

    const error = await client.refresh("rt-1").catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(RefreshRejectedError);
  });

  it("rejects a success response without an access token", async () => {
    const client = createSekankoClient(CONFIG, { fetchImpl: fakeFetch(() => json({ refresh_token: "rt-2" })), keys });

    await expect(client.refresh("rt-1")).rejects.toThrow();
  });
});

describe("revokeRefreshToken", () => {
  it("posts the token to the revocation endpoint", async () => {
    const fetchImpl = fakeFetch(() => new Response(null, { status: 200 }));
    const client = createSekankoClient(CONFIG, { fetchImpl, keys });

    await client.revokeRefreshToken("rt-old");

    const [url, init] = fetchImpl.mock.calls[1];
    expect(url).toBe(METADATA.revocation_endpoint);
    expect(Object.fromEntries(init?.body as URLSearchParams)).toEqual({
      token: "rt-old",
      token_type_hint: "refresh_token",
    });
  });

  it("does nothing when the issuer has no revocation endpoint", async () => {
    const withoutRevocation: Partial<typeof METADATA> = { ...METADATA };
    delete withoutRevocation.revocation_endpoint;
    const fetchImpl = fakeFetch(undefined, withoutRevocation);
    const client = createSekankoClient(CONFIG, { fetchImpl, keys });

    await client.revokeRefreshToken("rt-old");

    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("fails on an error response", async () => {
    const client = createSekankoClient(CONFIG, { fetchImpl: fakeFetch(() => json({}, 503)), keys });

    await expect(client.revokeRefreshToken("rt-old")).rejects.toThrow("503");
  });
});

describe("endSessionUrl", () => {
  it("builds an RP-initiated logout URL", async () => {
    const client = createSekankoClient(CONFIG, { fetchImpl: fakeFetch(), keys });

    const url = new URL((await client.endSessionUrl({ idToken: "id-1", postLogoutRedirectUri: "http://localhost:3000/" }))!);

    expect(`${url.origin}${url.pathname}`).toBe(METADATA.end_session_endpoint);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      id_token_hint: "id-1",
      client_id: "hoi4dle",
      post_logout_redirect_uri: "http://localhost:3000/",
    });
  });

  it("returns null when the issuer has no end-session endpoint", async () => {
    const withoutLogout: Partial<typeof METADATA> = { ...METADATA };
    delete withoutLogout.end_session_endpoint;
    const client = createSekankoClient(CONFIG, { fetchImpl: fakeFetch(undefined, withoutLogout), keys });

    await expect(client.endSessionUrl({ idToken: "id-1", postLogoutRedirectUri: "http://x/" })).resolves.toBeNull();
  });
});

describe("discovery", () => {
  it("is fetched once per issuer and reused", async () => {
    const fetchImpl = fakeFetch(() => json({ access_token: "at" }));
    const client = createSekankoClient(CONFIG, { fetchImpl, keys });

    await client.refresh("a");
    await client.refresh("b");

    const discoveryCalls = fetchImpl.mock.calls.filter(([url]) => url.toString().includes(".well-known"));
    expect(discoveryCalls).toHaveLength(1);
    expect(discoveryCalls[0][0].toString()).toBe("http://localhost:8080/.well-known/openid-configuration");
  });

  it("refuses an issuer that advertises a different identity", async () => {
    const client = createSekankoClient(CONFIG, {
      fetchImpl: fakeFetch(undefined, { ...METADATA, issuer: "http://127.0.0.1:8080" }),
      keys,
    });

    await expect(client.refresh("a")).rejects.toThrow("expected http://localhost:8080");
  });

  it("is retried after a failure instead of caching the error", async () => {
    let attempt = 0;
    const fetchImpl = vi.fn(async (input: string | URL | Request) => {
      if (input.toString().includes(".well-known")) {
        attempt += 1;
        return attempt === 1 ? json({}, 503) : json(METADATA);
      }
      return json({ access_token: "at" });
    });
    const client = createSekankoClient(CONFIG, { fetchImpl, keys });

    await expect(client.refresh("a")).rejects.toThrow("503");
    await expect(client.refresh("a")).resolves.toEqual({ access_token: "at" });
  });
});
