// @vitest-environment node
import { describe, expect, it } from "vitest";

import { profileToUser, sekankoProvider } from "./sekanko-provider";

const CONFIG = { issuer: "http://localhost:8080", clientId: "hoi4dle", clientSecret: "secret" };

describe("profileToUser", () => {
  it("prefers the nickname, then the display name, then the login", () => {
    expect(profileToUser({ sub: "1", nickname: "Nick", name: "Name", preferred_username: "login" }).name).toBe("Nick");
    expect(profileToUser({ sub: "1", name: "Name", preferred_username: "login" }).name).toBe("Name");
    expect(profileToUser({ sub: "1", preferred_username: "login" }).name).toBe("login");
    expect(profileToUser({ sub: "1", nickname: "", name: "Name" }).name).toBe("Name");
    expect(profileToUser({ sub: "1" }).name).toBeNull();
  });

  it("uses the avatar when SekankoAuth has one", () => {
    expect(profileToUser({ sub: "1", picture: "https://cdn.discordapp.com/avatars/1/a.png" }).image).toBe(
      "https://cdn.discordapp.com/avatars/1/a.png",
    );
    expect(profileToUser({ sub: "1" }).image).toBeNull();
    expect(profileToUser({ sub: "1", picture: "https://evil.example/a.png" }).image).toBeNull();
    expect(profileToUser({ sub: "1", picture: "http://cdn.discordapp.com/avatars/1/a.png" }).image).toBeNull();
  });
});

describe("sekankoProvider", () => {
  const provider = sekankoProvider(CONFIG);

  it("is an OIDC provider with PKCE, state and nonce that asks for no e-mail", () => {
    expect(provider).toMatchObject({ id: "sekanko", type: "oidc", issuer: CONFIG.issuer, clientId: "hoi4dle" });
    expect(provider.checks).toEqual(["pkce", "state", "nonce"]);
    expect(provider.authorization).toEqual({ params: { scope: "openid profile" } });
  });

  it("reads the profile from /userinfo, because the ID token carries only the subject", () => {
    expect(provider.idToken).toBe(false);
  });

  it("keys users by the stable subject", async () => {
    await expect(Promise.resolve(provider.profile!({ sub: "uuid-1", preferred_username: "login" }, {}))).resolves.toEqual({
      id: "uuid-1",
      name: "login",
      image: null,
    });
  });

  it("keeps every token field so verified claims reach the adapter", () => {
    const tokens = { access_token: "at", hoidle_roles: ["ROLE_USER"] };

    expect(provider.account!(tokens as never)).toBe(tokens);
  });
});
