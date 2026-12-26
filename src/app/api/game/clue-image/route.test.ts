// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getCatalogState } from "@/server/db/repositories/catalog-state.repository";
import { getServerEnv } from "@/server/env";
import { resetRateLimitersForTests } from "@/server/rate-limit";
import { getClueImage } from "@/server/services/clue-image.service";

import { GET } from "./route";

vi.mock("@/server/services/clue-image.service", () => ({ getClueImage: vi.fn() }));
vi.mock("@/server/db/repositories/catalog-state.repository", () => ({
  getCatalogState: vi.fn(async () => ({ maintenance: false, revision: 0, disabledModes: [] })),
}));
vi.mock("@/server/env", () => ({ getServerEnv: vi.fn() }));
vi.mock("@/server/db/repositories/entity.repository", () => ({
  createMongoEntityRepository: () => ({ kind: "entities" }),
}));
vi.mock("@/server/storage/s3-object-storage", () => ({
  createS3ObjectStorage: () => ({ kind: "storage" }),
}));

function get(query: string): NextRequest {
  return new NextRequest(`http://localhost/api/game/clue-image${query}`);
}

function expectNoStore(response: Response) {
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
}

describe("GET /api/game/clue-image", () => {
  beforeEach(() => {
    resetRateLimitersForTests();
    vi.mocked(getServerEnv).mockReturnValue("secret-from-env-123");
    vi.mocked(getCatalogState).mockResolvedValue({ maintenance: false, revision: 0, disabledModes: [] });
    vi.mocked(getClueImage).mockResolvedValue({ ok: true, image: Buffer.from("webp-bytes") });
  });

  afterEach(() => {
    vi.mocked(getClueImage).mockReset();
    vi.restoreAllMocks();
  });

  it("streams today's clue as an uncacheable WebP", async () => {
    const response = await GET(get("?mode=borders&day=2026-07-01"));

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/webp");
    expectNoStore(response);
    expect(Buffer.from(await response.arrayBuffer()).toString()).toBe("webp-bytes");
  });

  it("hides the clue during maintenance", async () => {
    vi.mocked(getCatalogState).mockResolvedValueOnce({ maintenance: true, revision: 0, disabledModes: [] });
    vi.mocked(getClueImage).mockClear();
    const response = await GET(get("?mode=borders"));
    expect(response.status).toBe(503);
    expectNoStore(response);
    expect(getClueImage).not.toHaveBeenCalled();
  });

  it("hides the clue of a mode that is turned off", async () => {
    vi.mocked(getCatalogState).mockResolvedValueOnce({ maintenance: false, revision: 0, disabledModes: ["borders"] });
    vi.mocked(getClueImage).mockClear();
    expect((await GET(get("?mode=borders"))).status).toBe(503);
    expect(getClueImage).not.toHaveBeenCalled();
  });

  it("wires the repository, storage, secret and current time into the service", async () => {
    await GET(get("?mode=borders"));

    expect(getServerEnv).toHaveBeenCalledWith("DAILY_SEED_SECRET");
    expect(getClueImage).toHaveBeenCalledWith("borders", {
      entities: { kind: "entities" },
      storage: { kind: "storage" },
      secret: "secret-from-env-123",
      now: expect.any(Date),
    });
  });

  it.each(["", "?mode=", "?mode=quiz", "?day=2026-07-01"])("rejects query %j", async (query) => {
    const response = await GET(get(query));

    expect(response.status).toBe(400);
    expectNoStore(response);
    expect(getClueImage).not.toHaveBeenCalled();
  });

  it("returns 404 for modes without a clue image", async () => {
    vi.mocked(getClueImage).mockResolvedValue({ ok: false, code: "UNSUPPORTED_MODE" });

    expect((await GET(get("?mode=classic"))).status).toBe(404);
  });

  it("returns 503 when there is no puzzle today", async () => {
    vi.mocked(getClueImage).mockResolvedValue({ ok: false, code: "NO_PUZZLE" });

    const response = await GET(get("?mode=borders"));

    expect(response.status).toBe(503);
    expectNoStore(response);
  });

  it("returns 500 without details when the stored image is missing or loading fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    vi.mocked(getClueImage).mockResolvedValueOnce({ ok: false, code: "MISSING_IMAGE" });
    const missing = await GET(get("?mode=borders"));

    vi.mocked(getClueImage).mockRejectedValueOnce(new Error("connect ECONNREFUSED seaweedfs:8333"));
    const failed = await GET(get("?mode=borders"));

    for (const response of [missing, failed]) {
      expect(response.status).toBe(500);
      expectNoStore(response);
      expect(await response.text()).not.toMatch(/seaweedfs|entities\//);
    }
  });

  it("answers 429 with Retry-After once a client exceeds the limit", async () => {
    vi.mocked(getClueImage).mockResolvedValue({ ok: true, image: Buffer.from("x") });
    let last = await GET(get("?mode=borders"));
    for (let i = 0; i < 30; i += 1) last = await GET(get("?mode=borders"));

    expect(last.status).toBe(429);
    expect(Number(last.headers.get("Retry-After"))).toBeGreaterThan(0);
  });
});
