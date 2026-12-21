// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import type { EntityRepository, EntityUpsert } from "../db/repositories/entity.repository";
import type { GameConfigRepository } from "../db/repositories/game-config.repository";
import { LEGACY_PUBLISHED_AT, seedCatalog } from "./seed-catalog";

const CSV = [
  "Name;Continents;Ideology;Historical faction;Stability;National focus tree;Access to the sea;Train researched;Formable nations;Civilian Factories;url",
  "Albanian Kingdom;Europe;Non-Aligned;None;65;false;true;false;None;2;Albania.png",
  "Argentina;South America;Non-Aligned;None;39;true;true;true;None;11;Argentyna.png",
].join("\n");

function fakeRepositories() {
  const gameConfig: GameConfigRepository = {
    getAttributes: vi.fn(),
    saveAttributes: vi.fn().mockResolvedValue(undefined),
  };
  const entities: EntityRepository = {
    findActive: vi.fn(),
    findBySlug: vi.fn(),
    upsertBySlug: vi
      .fn()
      .mockImplementation(async (rows: EntityUpsert[]) => ({ inserted: rows.length, updated: 0 })),
    setMedia: vi.fn(),
  };
  return { gameConfig, entities };
}

describe("seedCatalog", () => {
  it("saves attribute definitions and upserts every country", async () => {
    const repositories = fakeRepositories();

    const summary = await seedCatalog(CSV, repositories);

    expect(summary).toEqual({ attributes: 9, countries: 2, inserted: 2, updated: 0 });
    expect(repositories.gameConfig.saveAttributes).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ key: "stability", type: "number" })]),
    );
  });

  it("publishes legacy countries before any puzzle day and keeps CSV order in createdAt", async () => {
    const repositories = fakeRepositories();

    await seedCatalog(CSV, repositories);

    const [rows] = vi.mocked(repositories.entities.upsertBySlug).mock.calls[0];
    expect(rows.map(({ slug, createdAt, publishedAt }) => ({ slug, createdAt, publishedAt }))).toEqual([
      { slug: "albanian-kingdom", createdAt: LEGACY_PUBLISHED_AT, publishedAt: LEGACY_PUBLISHED_AT },
      {
        slug: "argentina",
        createdAt: new Date(LEGACY_PUBLISHED_AT.getTime() + 1_000),
        publishedAt: LEGACY_PUBLISHED_AT,
      },
    ]);
  });

  it("passes the repository summary through for re-runs", async () => {
    const repositories = fakeRepositories();
    vi.mocked(repositories.entities.upsertBySlug).mockResolvedValue({ inserted: 0, updated: 2 });

    await expect(seedCatalog(CSV, repositories)).resolves.toMatchObject({ inserted: 0, updated: 2 });
  });

  it("writes nothing when the CSV is invalid", async () => {
    const repositories = fakeRepositories();

    await expect(seedCatalog("Name\n", repositories)).rejects.toThrow(/missing columns/);
    expect(repositories.gameConfig.saveAttributes).not.toHaveBeenCalled();
    expect(repositories.entities.upsertBySlug).not.toHaveBeenCalled();
  });
});
