// @vitest-environment node
import { connection } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { resolveAccountAccess } from "./account-access.service";
import { auth } from "./auth";
import { getCurrentUser, requireAdmin, requireUser } from "./current-user";

const hasCookie = vi.hoisted(() => vi.fn<() => boolean>());
vi.mock("next/headers", () => ({ cookies: async () => ({ has: hasCookie }) }));
vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  }),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));
vi.mock("./auth", () => ({ auth: vi.fn() }));
vi.mock("./account-access.service", () => ({ resolveAccountAccess: vi.fn() }));
vi.mock("./sekanko-oidc", () => ({ createSekankoClient: vi.fn(() => ({})) }));
vi.mock("../db/repositories/auth.repository", () => ({ createMongoAuthRepository: vi.fn(() => ({})) }));

const SESSION = { expires: "2027-01-01", user: { id: "user-1", name: "Sekanko", image: null } };
const signedIn = () => vi.mocked(auth).mockResolvedValue(SESSION as never);

beforeEach(() => {
  hasCookie.mockReturnValue(true);
  vi.stubEnv("AUTH_ADMIN_ROLE", "ROLE_HOIDLE_ADMIN");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("getCurrentUser", () => {
  it("keeps guest play independent of Auth.js configuration without a session cookie", async () => {
    hasCookie.mockReturnValue(false);
    await expect(getCurrentUser()).resolves.toBeNull();
    expect(auth).not.toHaveBeenCalled();
  });

  it("returns null for guests without asking SekankoAuth", async () => {
    vi.mocked(auth).mockResolvedValue(null as never);

    await expect(getCurrentUser()).resolves.toBeNull();
    expect(resolveAccountAccess).not.toHaveBeenCalled();
  });

  it("reads the session only after opting into request-time rendering", async () => {
    vi.mocked(auth).mockResolvedValue(null as never);

    await getCurrentUser();

    expect(vi.mocked(connection).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(auth).mock.invocationCallOrder[0],
    );
  });

  it("marks users with the configured admin role as admins", async () => {
    signedIn();
    vi.mocked(resolveAccountAccess).mockResolvedValue({ status: "active", roles: ["ROLE_USER", "ROLE_HOIDLE_ADMIN"] });

    await expect(getCurrentUser()).resolves.toEqual({ id: "user-1", name: "Sekanko", image: null, isAdmin: true });
  });

  it("does not treat SekankoAuth's own admin role as a Hoidle admin", async () => {
    signedIn();
    vi.mocked(resolveAccountAccess).mockResolvedValue({ status: "active", roles: ["ROLE_USER", "ROLE_ADMIN"] });

    await expect(getCurrentUser()).resolves.toMatchObject({ isAdmin: false });
  });

  it("signs out accounts SekankoAuth no longer accepts", async () => {
    signedIn();
    vi.mocked(resolveAccountAccess).mockResolvedValue({ status: "revoked" });

    await expect(getCurrentUser()).resolves.toBeNull();
  });

  it("keeps the user but grants no role while SekankoAuth is unreachable", async () => {
    signedIn();
    vi.mocked(resolveAccountAccess).mockResolvedValue({ status: "unavailable" });

    await expect(getCurrentUser()).resolves.toMatchObject({ id: "user-1", isAdmin: false });
  });
});

describe("requireUser / requireAdmin", () => {
  it("sends guests to sign in", async () => {
    vi.mocked(auth).mockResolvedValue(null as never);

    await expect(requireUser()).rejects.toThrow("NEXT_REDIRECT /login");
  });

  it("hides admin pages from signed-in non-admins", async () => {
    signedIn();
    vi.mocked(resolveAccountAccess).mockResolvedValue({ status: "active", roles: ["ROLE_USER"] });

    await expect(requireAdmin()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("returns the admin", async () => {
    signedIn();
    vi.mocked(resolveAccountAccess).mockResolvedValue({ status: "active", roles: ["ROLE_HOIDLE_ADMIN"] });

    await expect(requireAdmin()).resolves.toMatchObject({ id: "user-1", isAdmin: true });
  });
});
