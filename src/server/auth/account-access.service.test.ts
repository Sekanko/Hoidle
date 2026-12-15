// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ProviderTokens, StoredAccount } from "../db/repositories/auth.repository";
import { REFRESH_MARGIN_MS, resolveAccountAccess, SEKANKO_PROVIDER_ID } from "./account-access.service";
import { type AccessTokenClaims, RefreshRejectedError } from "./sekanko-oidc";

const NOW = new Date("2026-12-15T12:00:00Z");
const SUB = "cc3e7395-e2f8-4b56-8ceb-87b776cf73ee";

function storedAccount(overrides: Partial<StoredAccount> = {}): StoredAccount {
  return {
    id: "account-1",
    userId: "user-1",
    provider: SEKANKO_PROVIDER_ID,
    providerAccountId: SUB,
    login: "sekanko",
    roles: ["ROLE_USER"],
    refreshToken: "rt-1",
    idToken: "id-1",
    accessExpiresAt: new Date(NOW.getTime() + 10 * 60_000),
    ...overrides,
  };
}

const EXPIRED = { accessExpiresAt: new Date(NOW.getTime() - 1000) };

function claims(overrides: Partial<AccessTokenClaims> = {}): AccessTokenClaims {
  return { sub: SUB, login: "sekanko", roles: ["ROLE_USER", "ROLE_HOIDLE_ADMIN"], exp: NOW.getTime() / 1000 + 900, ...overrides };
}

function setup(initial: StoredAccount | null) {
  let account = initial;
  const repository = {
    findAccountByUser: vi.fn(async () => account),
    replaceTokens: vi.fn(async (_id: string, expected: string, tokens: ProviderTokens) => {
      if (!account || account.refreshToken !== expected) return false;
      account = { ...account, ...tokens };
      return true;
    }),
    clearTokens: vi.fn(async () => {
      if (account) account = { ...account, refreshToken: null, idToken: null, accessExpiresAt: null, roles: [] };
    }),
    deleteSessionsOfUser: vi.fn(async () => {}),
  };
  const client = {
    refresh: vi.fn(async () => ({ access_token: "at-2", refresh_token: "rt-2", id_token: "id-2" })),
    verifyAccessToken: vi.fn(async () => claims()),
  };
  return {
    repository,
    client,
    deps: { repository, client, now: () => NOW },
    current: () => account,
    rotateElsewhere: (refreshToken: string) => {
      account = { ...account!, refreshToken, roles: ["ROLE_USER", "FROM_OTHER_INSTANCE"] };
    },
  };
}

let consoleError: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  consoleError.mockRestore();
});

describe("resolveAccountAccess", () => {
  it("uses the stored roles while the last access token is fresh", async () => {
    const { deps, client } = setup(storedAccount());

    await expect(resolveAccountAccess("user-1", deps)).resolves.toEqual({ status: "active", roles: ["ROLE_USER"] });
    expect(client.refresh).not.toHaveBeenCalled();
  });

  it("refreshes slightly before the access token expires", async () => {
    const { deps, client } = setup(
      storedAccount({ accessExpiresAt: new Date(NOW.getTime() + REFRESH_MARGIN_MS - 1) }),
    );

    await resolveAccountAccess("user-1", deps);

    expect(client.refresh).toHaveBeenCalledOnce();
  });

  it("refreshes an expired token and stores the rotated tokens and new roles", async () => {
    const { deps, client, current } = setup(storedAccount(EXPIRED));

    const access = await resolveAccountAccess("user-1", deps);

    expect(access).toEqual({ status: "active", roles: ["ROLE_USER", "ROLE_HOIDLE_ADMIN"] });
    expect(client.refresh).toHaveBeenCalledWith("rt-1");
    expect(client.verifyAccessToken).toHaveBeenCalledWith("at-2");
    expect(current()).toMatchObject({
      refreshToken: "rt-2",
      idToken: "id-2",
      roles: ["ROLE_USER", "ROLE_HOIDLE_ADMIN"],
      accessExpiresAt: new Date(NOW.getTime() + 900_000),
    });
  });

  it("keeps the refresh and ID tokens when the response does not rotate them", async () => {
    const { deps, client, current } = setup(storedAccount(EXPIRED));
    client.refresh.mockResolvedValue({ access_token: "at-2" } as never);

    await resolveAccountAccess("user-1", deps);

    expect(current()).toMatchObject({ refreshToken: "rt-1", idToken: "id-1" });
  });

  it("refreshes once for concurrent requests, because refresh tokens are single-use", async () => {
    const { deps, client } = setup(storedAccount(EXPIRED));

    const results = await Promise.all([1, 2, 3, 4, 5].map(() => resolveAccountAccess("user-1", deps)));

    expect(client.refresh).toHaveBeenCalledOnce();
    expect(new Set(results.map((result) => JSON.stringify(result))).size).toBe(1);
    expect(results[0]).toEqual({ status: "active", roles: ["ROLE_USER", "ROLE_HOIDLE_ADMIN"] });
  });

  it("refreshes again once the refreshed token has expired too", async () => {
    const { deps, client } = setup(storedAccount(EXPIRED));
    client.verifyAccessToken.mockResolvedValueOnce(claims({ exp: NOW.getTime() / 1000 - 1 }));
    client.refresh
      .mockResolvedValueOnce({ access_token: "at-2", refresh_token: "rt-2", id_token: "id-2" })
      .mockResolvedValueOnce({ access_token: "at-3", refresh_token: "rt-3", id_token: "id-3" });

    await resolveAccountAccess("user-1", deps);
    await resolveAccountAccess("user-1", deps);

    expect(client.refresh.mock.calls).toEqual([["rt-1"], ["rt-2"]]);
  });

  it("uses the tokens of another instance that rotated first instead of signing the user out", async () => {
    const { deps, client, repository, rotateElsewhere } = setup(storedAccount(EXPIRED));
    client.refresh.mockImplementation(async () => {
      rotateElsewhere("rt-other");
      throw new RefreshRejectedError("invalid_grant");
    });

    await expect(resolveAccountAccess("user-1", deps)).resolves.toEqual({
      status: "active",
      roles: ["ROLE_USER", "FROM_OTHER_INSTANCE"],
    });
    expect(repository.clearTokens).not.toHaveBeenCalled();
  });

  it("does not overwrite tokens another instance stored while this refresh was in flight", async () => {
    const { deps, client, current, rotateElsewhere } = setup(storedAccount(EXPIRED));
    client.verifyAccessToken.mockImplementation(async () => {
      rotateElsewhere("rt-other");
      return claims();
    });

    await expect(resolveAccountAccess("user-1", deps)).resolves.toEqual({
      status: "active",
      roles: ["ROLE_USER", "FROM_OTHER_INSTANCE"],
    });
    expect(current()?.refreshToken).toBe("rt-other");
  });

  it("revokes the account and ends every session when SekankoAuth refuses the refresh token", async () => {
    const { deps, client, repository, current } = setup(storedAccount(EXPIRED));
    client.refresh.mockRejectedValue(new RefreshRejectedError("Account is disabled"));

    await expect(resolveAccountAccess("user-1", deps)).resolves.toEqual({ status: "revoked" });
    expect(current()).toMatchObject({ refreshToken: null, roles: [] });
    expect(repository.deleteSessionsOfUser).toHaveBeenCalledWith("user-1");
  });

  it("keeps the user signed in without roles when SekankoAuth cannot be reached", async () => {
    const { deps, client, repository, current } = setup(storedAccount(EXPIRED));
    client.refresh.mockRejectedValue(new TypeError("fetch failed"));

    await expect(resolveAccountAccess("user-1", deps)).resolves.toEqual({ status: "unavailable" });
    expect(repository.clearTokens).not.toHaveBeenCalled();
    expect(repository.deleteSessionsOfUser).not.toHaveBeenCalled();
    expect(current()?.refreshToken).toBe("rt-1");
  });

  it("revokes the account when the new access token fails verification", async () => {
    const { deps, client, repository } = setup(storedAccount(EXPIRED));
    client.verifyAccessToken.mockRejectedValue(new Error("signature verification failed"));

    await expect(resolveAccountAccess("user-1", deps)).resolves.toEqual({ status: "revoked" });
    expect(repository.replaceTokens).not.toHaveBeenCalled();
    expect(repository.deleteSessionsOfUser).toHaveBeenCalledWith("user-1");
  });

  it("revokes the account when the new access token belongs to another subject", async () => {
    const { deps, client, repository } = setup(storedAccount(EXPIRED));
    client.verifyAccessToken.mockResolvedValue(claims({ sub: "someone-else" }));

    await expect(resolveAccountAccess("user-1", deps)).resolves.toEqual({ status: "revoked" });
    expect(repository.replaceTokens).not.toHaveBeenCalled();
  });

  it.each([
    ["has no linked account", null],
    ["was signed out (no refresh token)", storedAccount({ refreshToken: null })],
  ])("treats a user who %s as revoked", async (_, account) => {
    const { deps, client } = setup(account);

    await expect(resolveAccountAccess("user-1", deps)).resolves.toEqual({ status: "revoked" });
    expect(client.refresh).not.toHaveBeenCalled();
  });

  it("refreshes an account whose expiry is unknown", async () => {
    const { deps, client } = setup(storedAccount({ accessExpiresAt: null }));

    await resolveAccountAccess("user-1", deps);

    expect(client.refresh).toHaveBeenCalledOnce();
  });
});
