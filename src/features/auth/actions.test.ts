// @vitest-environment node
import { redirect } from "next/navigation";
import { afterEach, describe, expect, it, vi } from "vitest";

import { auth, signIn, signOut } from "@/server/auth/auth";
import { createSekankoClient } from "@/server/auth/sekanko-oidc";
import { createMongoAuthRepository } from "@/server/db/repositories/auth.repository";

import { signInAction, signOutAction } from "./actions";

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  }),
}));
vi.mock("@/server/auth/auth", () => ({ auth: vi.fn(), signIn: vi.fn(), signOut: vi.fn() }));
vi.mock("@/server/auth/request-origin", () => ({ requestOrigin: vi.fn(async () => "http://localhost:3000") }));
vi.mock("@/server/auth/sekanko-oidc", () => ({ createSekankoClient: vi.fn() }));
vi.mock("@/server/db/repositories/auth.repository", () => ({ createMongoAuthRepository: vi.fn() }));

const ACCOUNT = { id: "account-1", userId: "user-1", idToken: "id-1" };

function setupRepository(account: Partial<typeof ACCOUNT> | null = ACCOUNT) {
  const repository = {
    findAccountByUser: vi.fn(async () => account),
    clearTokens: vi.fn(async () => {}),
    deleteSessionsOfUser: vi.fn(async () => {}),
  };
  vi.mocked(createMongoAuthRepository).mockReturnValue(repository as never);
  return repository;
}

function setupClient(endSessionUrl: () => Promise<string | null>) {
  const client = { endSessionUrl: vi.fn(endSessionUrl) };
  vi.mocked(createSekankoClient).mockReturnValue(client as never);
  return client;
}

function form(redirectTo: string) {
  const data = new FormData();
  data.set("redirectTo", redirectTo);
  return data;
}

afterEach(() => {
  vi.clearAllMocks();
});

describe("signInAction", () => {
  it("starts the SekankoAuth flow and returns to the page the user came from", async () => {
    await signInAction(form("/borders"));

    expect(signIn).toHaveBeenCalledWith("sekanko", { redirectTo: "/borders" });
  });

  it("never returns to another site", async () => {
    await signInAction(form("https://evil.example"));

    expect(signIn).toHaveBeenCalledWith("sekanko", { redirectTo: "/" });
  });
});

describe("signOutAction", () => {
  it("ends every Hoidle session and continues to SekankoAuth's logout", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "user-1" } } as never);
    const repository = setupRepository();
    const client = setupClient(async () => "http://localhost:8080/connect/logout?id_token_hint=id-1");

    await expect(signOutAction()).rejects.toThrow("NEXT_REDIRECT http://localhost:8080/connect/logout?id_token_hint=id-1");

    expect(client.endSessionUrl).toHaveBeenCalledWith({
      idToken: "id-1",
      postLogoutRedirectUri: "http://localhost:3000/",
    });
    expect(repository.clearTokens).toHaveBeenCalledWith("account-1");
    expect(repository.deleteSessionsOfUser).toHaveBeenCalledWith("user-1");
    expect(signOut).toHaveBeenCalledWith({ redirect: false });
  });

  it("still signs out locally when SekankoAuth's logout URL cannot be built", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "user-1" } } as never);
    const repository = setupRepository();
    setupClient(async () => {
      throw new Error("discovery failed");
    });
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(signOutAction()).rejects.toThrow("NEXT_REDIRECT /");

    expect(repository.clearTokens).toHaveBeenCalled();
    expect(signOut).toHaveBeenCalled();
  });

  it("skips SekankoAuth when there is no ID token to identify the session", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "user-1" } } as never);
    setupRepository({ ...ACCOUNT, idToken: undefined });
    const client = setupClient(async () => "unused");

    await expect(signOutAction()).rejects.toThrow("NEXT_REDIRECT /");
    expect(client.endSessionUrl).not.toHaveBeenCalled();
  });

  it("just goes home for guests", async () => {
    vi.mocked(auth).mockResolvedValue(null as never);

    await expect(signOutAction()).rejects.toThrow("NEXT_REDIRECT /");
    expect(createMongoAuthRepository).not.toHaveBeenCalled();
    expect(vi.mocked(redirect)).toHaveBeenCalledWith("/");
  });
});
