// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const find = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("../connection", () => ({ connectToDatabase: vi.fn(async () => undefined) }));
vi.mock("../models/entity.model", () => ({ EntityModel: { find: (...args: unknown[]) => find(...args) } }));

import { createMongoEntityRepository, invalidateActiveEntitiesCache } from "./entity.repository";

const doc = (name: string) => ({
  name,
  slug: name,
  attributes: {},
  media: null,
  isActive: true,
  createdAt: new Date(0),
  publishedAt: null,
});

const query = (docs: unknown[]) => ({ lean: async () => docs });

describe("findActive cache", () => {
  beforeEach(() => {
    find.mockReset();
    invalidateActiveEntitiesCache();
  });

  it("caches the result between calls", async () => {
    find.mockReturnValue(query([doc("a")]));
    const repo = createMongoEntityRepository();
    await repo.findActive();
    await repo.findActive();
    expect(find).toHaveBeenCalledTimes(1);
  });

  it("does not store a result read before an invalidation", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    find.mockReturnValueOnce({
      lean: async () => {
        await gate;
        return [doc("stale")];
      },
    });
    const repo = createMongoEntityRepository();

    const pending = repo.findActive();
    await Promise.resolve();
    invalidateActiveEntitiesCache();
    release();
    expect((await pending).map((e) => e.name)).toEqual(["stale"]);

    find.mockReturnValueOnce(query([doc("fresh")]));
    expect((await repo.findActive()).map((e) => e.name)).toEqual(["fresh"]);
  });
});
