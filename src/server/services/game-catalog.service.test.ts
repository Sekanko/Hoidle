// @vitest-environment node
import { cacheLife, cacheTag } from "next/cache";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { EntityRecord } from "../db/repositories/entity.repository";
import { CATALOG_CACHE_TAGS, getClassicColumns, getGuessOptions } from "./game-catalog.service";

const { findActive, getAttributes } = vi.hoisted(() => ({
  findActive: vi.fn(),
  getAttributes: vi.fn(),
}));

vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("../db/repositories/entity.repository", () => ({
  createMongoEntityRepository: () => ({ findActive }),
}));
vi.mock("../db/repositories/game-config.repository", () => ({
  createMongoGameConfigRepository: () => ({ getAttributes }),
}));

function entity(name: string, overrides: Partial<EntityRecord> = {}): EntityRecord {
  return {
    name,
    slug: name.toLowerCase(),
    attributes: { stability: 50 },
    media: null,
    isActive: true,
    createdAt: new Date("2025-01-01T00:00:00Z"),
    publishedAt: new Date("2025-01-01T00:00:00Z"),
    ...overrides,
  };
}

afterEach(() => {
  vi.clearAllMocks();
});

describe("getClassicColumns", () => {
  it("exposes only key, label and type in definition order", async () => {
    getAttributes.mockResolvedValue([
      { key: "ideology", label: "Ideology", type: "exact", order: 0, options: ["Democratic"] },
      { key: "stability", label: "Stability", type: "number", order: 1 },
    ]);

    await expect(getClassicColumns()).resolves.toEqual([
      { key: "ideology", label: "Ideology", type: "exact" },
      { key: "stability", label: "Stability", type: "number" },
    ]);
  });

  it("is cached for hours under the game-config tag", async () => {
    getAttributes.mockResolvedValue([]);

    await getClassicColumns();

    expect(cacheLife).toHaveBeenCalledWith("hours");
    expect(cacheTag).toHaveBeenCalledWith(CATALOG_CACHE_TAGS.gameConfig);
  });
});

describe("getGuessOptions", () => {
  it("lists published entities by name with only slug and name", async () => {
    findActive.mockResolvedValue([
      entity("Peru"),
      entity("Draft", { publishedAt: null }),
      entity("Australia"),
    ]);

    await expect(getGuessOptions()).resolves.toEqual([
      { slug: "australia", name: "Australia" },
      { slug: "peru", name: "Peru" },
    ]);
  });

  it("is cached for hours under the entities tag", async () => {
    findActive.mockResolvedValue([]);

    await getGuessOptions();

    expect(cacheLife).toHaveBeenCalledWith("hours");
    expect(cacheTag).toHaveBeenCalledWith(CATALOG_CACHE_TAGS.entities);
  });
});
