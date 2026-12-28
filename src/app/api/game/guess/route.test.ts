// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getCurrentUser } from "@/server/auth/current-user";
import { getCatalogState } from "@/server/db/repositories/catalog-state.repository";
import { recordGuess } from "@/server/db/repositories/results.repository";
import { getServerEnv } from "@/server/env";
import { resetRateLimitersForTests } from "@/server/rate-limit";
import { submitGuess } from "@/server/services/guess.service";
import type { GuessResponse } from "@/shared/guess.schema";

import { POST } from "./route";

vi.mock("@/server/auth/current-user", () => ({ getCurrentUser: vi.fn() }));
vi.mock("@/server/db/repositories/results.repository", () => ({ recordGuess: vi.fn() }));
vi.mock("@/server/db/repositories/catalog-state.repository", () => ({ getCatalogState: vi.fn() }));
vi.mock("@/server/services/guess.service", () => ({ submitGuess: vi.fn() }));
vi.mock("@/server/env", () => ({ getServerEnv: vi.fn() }));
vi.mock("@/server/db/repositories/entity.repository", () => ({
  createMongoEntityRepository: () => ({ kind: "entities" }),
}));
vi.mock("@/server/db/repositories/game-config.repository", () => ({
  createMongoGameConfigRepository: () => ({ kind: "gameConfig" }),
}));

const RESPONSE: GuessResponse = {
  revision: 7,
  puzzleDate: "2026-07-01",
  correct: false,
  guess: { slug: "chile", name: "Chile", values: { stability: 21 } },
  results: { stability: "higher" },
};

function post(body: unknown): Request {
  return new Request("http://localhost/api/game/guess", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("POST /api/game/guess", () => {
  beforeEach(() => {
    resetRateLimitersForTests();
    vi.mocked(getCurrentUser).mockResolvedValue(null);
    vi.mocked(getCatalogState).mockResolvedValue({ maintenance: false, revision: 7, disabledModes: [] });
    vi.mocked(getServerEnv).mockReturnValue("secret-from-env-123");
    vi.mocked(submitGuess).mockResolvedValue({ ok: true, response: RESPONSE });
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it("answers 429 with Retry-After once a client exceeds the limit", async () => {
    let last = await POST(post({ mode: "classic", slug: "chile" }));
    for (let i = 0; i < 60; i += 1) last = await POST(post({ mode: "classic", slug: "chile" }));

    expect(last.status).toBe(429);
    expect(Number(last.headers.get("Retry-After"))).toBeGreaterThan(0);
  });

  it("returns the guess result without allowing caching", async () => {
    const response = await POST(post({ mode: "classic", slug: "chile" }));

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual(RESPONSE);
    expect(recordGuess).not.toHaveBeenCalled();
  });

  it("refuses every guess during maintenance without checking or recording it", async () => {
    vi.mocked(getCatalogState).mockResolvedValue({ maintenance: true, revision: 7, disabledModes: [] });
    vi.mocked(getCurrentUser).mockResolvedValue({ id: "u1", name: null, image: null, isAdmin: true });
    const response = await POST(post({ mode: "classic", slug: "chile" }));
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "MAINTENANCE" } });
    expect(submitGuess).not.toHaveBeenCalled();
    expect(recordGuess).not.toHaveBeenCalled();
  });

  it("refuses an oversized body", async () => {
    const response = await POST(post({ mode: "classic", slug: "chile", padding: "x".repeat(5_000) }));
    expect(response.status).toBe(400);
    expect(submitGuess).not.toHaveBeenCalled();
  });

  it("refuses guesses only for a mode that is turned off", async () => {
    vi.mocked(getCatalogState).mockResolvedValue({ maintenance: false, revision: 7, disabledModes: ["borders"] });
    const response = await POST(post({ mode: "borders", slug: "chile" }));
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "MODE_DISABLED" } });
    expect(submitGuess).not.toHaveBeenCalled();
    expect((await POST(post({ mode: "classic", slug: "chile" }))).status).toBe(200);
  });

  it("records a signed-in player's verified guess, including misses", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({ id: "u1", name: null, image: null, isAdmin: false });
    const response = await POST(post({ mode: "classic", slug: "chile", expectedPlayerId: "u1" }));
    expect(response.status).toBe(200);
    expect(recordGuess).toHaveBeenCalledWith("u1", "classic", RESPONSE);
  });

  it.each([["u1", null], ["u1", "u2"], [null, "u1"]])(
    "rejects a stale board after switching from %s to %s",
    async (expectedPlayerId, id) => {
      vi.mocked(getCurrentUser).mockResolvedValue(id ? { id, name: null, image: null, isAdmin: false } : null);
      const response = await POST(post({ mode: "classic", slug: "chile", expectedPlayerId }));
      expect(response.status).toBe(409);
      expect(recordGuess).not.toHaveBeenCalled();
    },
  );

  it("allows retrying a winning guess when the save fails", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({ id: "u1", name: null, image: null, isAdmin: false });
    vi.mocked(submitGuess).mockResolvedValue({ ok: true, response: { ...RESPONSE, correct: true } });
    vi.mocked(recordGuess).mockRejectedValueOnce(new Error("write failed"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect((await POST(post({ mode: "classic", slug: "chile" }))).status).toBe(500);
    } finally {
      log.mockRestore();
    }
  });

  it("passes the validated request, the secret and the current time to the service", async () => {
    vi.useFakeTimers({ now: new Date("2026-07-01T22:30:00Z"), toFake: ["Date"] });

    await POST(post({ mode: "borders", slug: "chile" }));

    expect(getServerEnv).toHaveBeenCalledWith("DAILY_SEED_SECRET");
    expect(submitGuess).toHaveBeenCalledWith(
      { mode: "borders", slug: "chile" },
      {
        entities: { kind: "entities" },
        gameConfig: { kind: "gameConfig" },
        secret: "secret-from-env-123",
        now: new Date("2026-07-01T22:30:00Z"),
      },
    );
  });

  it.each([
    ["invalid JSON", "{not json"],
    ["an empty body", ""],
    ["a missing slug", { mode: "classic" }],
    ["an unknown mode", { mode: "silhouette", slug: "chile" }],
    ["a malformed slug", { mode: "classic", slug: "Chile!" }],
    ["an overly long slug", { mode: "classic", slug: "a".repeat(121) }],
    ["extra fields", { mode: "classic", slug: "chile", answer: "peru" }],
    ["an array body", [{ mode: "classic", slug: "chile" }]],
  ])("rejects %s with 400 before touching the service", async (_case, body) => {
    const response = await POST(post(body));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "INVALID_REQUEST" } });
    expect(submitGuess).not.toHaveBeenCalled();
  });

  it.each([
    ["UNKNOWN_ENTITY", 422],
    ["NO_PUZZLE", 503],
  ] as const)("maps %s to HTTP %i", async (code, status) => {
    vi.mocked(submitGuess).mockResolvedValue({ ok: false, code });

    const response = await POST(post({ mode: "classic", slug: "atlantis" }));

    expect(response.status).toBe(status);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    await expect(response.json()).resolves.toMatchObject({ error: { code } });
    expect(recordGuess).not.toHaveBeenCalled();
  });

  it.each([
    ["the service throws", () => vi.mocked(submitGuess).mockRejectedValue(new Error("db down"))],
    [
      "the secret is not configured",
      () =>
        vi.mocked(getServerEnv).mockImplementation(() => {
          throw new Error("DAILY_SEED_SECRET is not set");
        }),
    ],
  ])("returns a generic 500 when %s", async (_case, arrange) => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    arrange();

    const response = await POST(post({ mode: "classic", slug: "chile" }));
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toMatchObject({ error: { code: "INTERNAL" } });
    expect(JSON.stringify(body)).not.toMatch(/db down|DAILY_SEED_SECRET/);
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });
});
