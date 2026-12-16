// @vitest-environment node
import type { Account } from "next-auth";
import type { AdapterAccount } from "next-auth/adapters";
import { describe, expect, it, type Mocked, vi } from "vitest";

import type { AuthRepository } from "../db/repositories/auth.repository";
import { createAuthAdapter, markAccountVerified, verifiedTokensOf } from "./auth-adapter";

const CLAIMS = { sub: "sub-1", login: "sekanko", roles: ["ROLE_USER"], exp: 1_800_000_000 };
const USER = { id: "665f1c2e8a095f36333c4eb2", name: "Sekanko", image: null };

function oauthAccount(): Account {
  return {
    provider: "sekanko",
    type: "oidc",
    providerAccountId: "sub-1",
    access_token: "at",
    refresh_token: "rt",
    id_token: "id",
  };
}

function fakeRepository(): Mocked<AuthRepository> {
  return {
    createUser: vi.fn(async () => USER),
    findUser: vi.fn(async () => USER),
    findUserByAccount: vi.fn(async () => USER),
    updateUser: vi.fn(async () => USER),
    linkAccount: vi.fn(async () => {}),
    saveSignInTokens: vi.fn(async () => {}),
    findAccountByUser: vi.fn(async () => null),
    replaceTokens: vi.fn(async () => true),
    clearTokens: vi.fn(async () => {}),
    createSession: vi.fn(async () => {}),
    findSessionAndUser: vi.fn<AuthRepository["findSessionAndUser"]>(async () => null),
    updateSessionExpiry: vi.fn(async () => null),
    deleteSession: vi.fn(async () => {}),
    deleteSessionsOfUser: vi.fn(async () => {}),
    findUserIdByAccount: vi.fn(async () => USER.id),
    deleteUserRecords: vi.fn(async () => {}),
  };
}

describe("verified account tokens", () => {
  it("survive Auth.js copying the account object field by field", () => {
    const account = oauthAccount();
    markAccountVerified(account, CLAIMS);

    const { type, provider, providerAccountId, ...tokenSet } = account;
    const copied = { ...tokenSet, type, provider, providerAccountId, userId: USER.id };

    expect(verifiedTokensOf(copied)).toEqual({
      login: "sekanko",
      roles: ["ROLE_USER"],
      refreshToken: "rt",
      idToken: "id",
      accessExpiresAt: new Date(1_800_000_000_000),
    });
  });

  it("are refused when the access token was never verified", () => {
    expect(() => verifiedTokensOf(oauthAccount())).toThrow("not verified");
  });

  it("store missing provider tokens as null", () => {
    const account: Account = { provider: "sekanko", type: "oidc", providerAccountId: "sub-1" };
    markAccountVerified(account, CLAIMS);

    expect(verifiedTokensOf(account)).toMatchObject({ refreshToken: null, idToken: null });
  });
});

describe("createAuthAdapter", () => {
  it("creates users from the profile without an e-mail", async () => {
    const repository = fakeRepository();
    const adapter = createAuthAdapter(repository);

    const user = await adapter.createUser!({
      id: "ignored",
      name: "Sekanko",
      image: "https://cdn.discordapp.com/avatars/1/a.png",
      email: "",
      emailVerified: null,
    });

    expect(repository.createUser).toHaveBeenCalledWith({
      name: "Sekanko",
      image: "https://cdn.discordapp.com/avatars/1/a.png",
    });
    expect(user).toEqual({ ...USER, email: "", emailVerified: null });
  });

  it("never matches users by e-mail", async () => {
    await expect(createAuthAdapter(fakeRepository()).getUserByEmail!("a@b.c")).resolves.toBeNull();
  });

  it("links an account with the verified tokens only", async () => {
    const repository = fakeRepository();
    const account = oauthAccount();
    markAccountVerified(account, CLAIMS);

    await createAuthAdapter(repository).linkAccount!({ ...account, userId: USER.id } as AdapterAccount);

    expect(repository.linkAccount).toHaveBeenCalledWith({
      userId: USER.id,
      provider: "sekanko",
      providerAccountId: "sub-1",
      tokens: verifiedTokensOf(account),
    });
  });

  it("refuses to link an unverified account", async () => {
    const repository = fakeRepository();

    await expect(
      createAuthAdapter(repository).linkAccount!({ ...oauthAccount(), userId: USER.id } as AdapterAccount),
    ).rejects.toThrow("not verified");
    expect(repository.linkAccount).not.toHaveBeenCalled();
  });

  it("round-trips sessions through the repository", async () => {
    const repository = fakeRepository();
    const adapter = createAuthAdapter(repository);
    const expires = new Date("2027-01-14T00:00:00Z");
    repository.findSessionAndUser.mockResolvedValue({ session: { userId: USER.id, expires }, user: USER });

    await adapter.createSession!({ sessionToken: "token", userId: USER.id, expires });
    const found = await adapter.getSessionAndUser!("token");

    expect(repository.createSession).toHaveBeenCalledWith("token", { userId: USER.id, expires });
    expect(found).toEqual({
      session: { sessionToken: "token", userId: USER.id, expires },
      user: { ...USER, email: "", emailVerified: null },
    });
  });

  it("reports an unknown session as missing", async () => {
    await expect(createAuthAdapter(fakeRepository()).getSessionAndUser!("nope")).resolves.toBeNull();
  });

  it("only updates the profile fields Auth.js passes", async () => {
    const repository = fakeRepository();

    await createAuthAdapter(repository).updateUser!({ id: USER.id, name: "New" });

    expect(repository.updateUser).toHaveBeenCalledWith(USER.id, { name: "New" });
  });

  it("deletes sessions by token", async () => {
    const repository = fakeRepository();

    await createAuthAdapter(repository).deleteSession!("token");

    expect(repository.deleteSession).toHaveBeenCalledWith("token");
  });
});
