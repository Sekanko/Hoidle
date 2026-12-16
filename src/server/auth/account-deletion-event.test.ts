// @vitest-environment node
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { beforeAll, describe, expect, it } from "vitest";

import { ACCOUNT_DELETED_EVENT, verifyAccountDeletionSet } from "./account-deletion-event";

const ISSUER = "http://localhost:8080";
const AUDIENCE = "hoi4dle";
const SUBJECT = "cc3e7395-e2f8-4b56-8ceb-87b776cf73ee";

let signingKey: CryptoKey;
let keys: ReturnType<typeof createLocalJWKSet>;
let otherKey: CryptoKey;

beforeAll(async () => {
  const pair = await generateKeyPair("RS256");
  signingKey = pair.privateKey;
  keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), kid: "k1", alg: "RS256" }] });
  otherKey = (await generateKeyPair("RS256")).privateKey;
});

function token({
  claims = {},
  header = { typ: "secevent+jwt" },
  key = signingKey,
  issuer = ISSUER,
  audience = AUDIENCE,
}: {
  claims?: Record<string, unknown>;
  header?: Record<string, string>;
  key?: CryptoKey;
  issuer?: string;
  audience?: string;
} = {}) {
  return new SignJWT({
    events: { [ACCOUNT_DELETED_EVENT]: {} },
    ...claims,
  })
    .setProtectedHeader({ alg: "RS256", kid: "k1", ...header })
    .setIssuer(issuer)
    .setAudience(audience)
    .setSubject(SUBJECT)
    .setIssuedAt()
    .setJti("notice-1")
    .sign(key);
}

describe("verifyAccountDeletionSet", () => {
  const options = () => ({ issuer: ISSUER, audience: AUDIENCE, keys });

  it("returns the deleted account and the notice id", async () => {
    await expect(verifyAccountDeletionSet(await token(), options())).resolves.toEqual({
      subject: SUBJECT,
      jti: "notice-1",
    });
  });

  it.each([
    ["an access token", () => token({ claims: { login: "sekanko", roles: ["ROLE_USER"] }, header: { typ: "at+jwt" } })],
    ["a token with a nonce", () => token({ claims: { nonce: "login-nonce" } })],
    ["another issuer", () => token({ issuer: "http://evil.example" })],
    ["another audience", () => token({ audience: "other-app" })],
    ["a different event", () => token({ claims: { events: { "https://example.test/other": {} } } })],
    ["a token signed by another key", () => token({ key: otherKey })],
  ])("rejects %s", async (_, sign) => {
    await expect(verifyAccountDeletionSet(await sign(), options())).rejects.toThrow();
  });
});
