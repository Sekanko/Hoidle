// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { EntityRecord, EntityRepository } from "../db/repositories/entity.repository";
import type { ObjectStorage } from "../storage/object-storage";
import { clearClueImageCache, getClueImage } from "./clue-image.service";
import { selectDailyEntity } from "./daily-selector.service";

vi.mock("./image-processor.service", () => ({
  renderClueImage: vi.fn(async (input: Buffer) => Buffer.concat([Buffer.from("clue:"), input])),
}));

const SECRET = "test-secret-0123456789";
const NOW = new Date("2026-07-01T10:00:00Z");
const PUBLISHED = new Date("2025-01-01T00:00:00Z");

function entity(slug: string, withMedia = true): EntityRecord {
  return {
    name: slug,
    slug,
    attributes: {},
    media: withMedia ? { s3Key: `entities/${slug}.webp`, cropFocus: { x: 0.5, y: 0.5, rotation: 0 } } : null,
    isActive: true,
    createdAt: new Date(PUBLISHED.getTime() + slug.charCodeAt(0)),
    publishedAt: PUBLISHED,
  };
}

const POOL = ["chile", "peru", "poland", "denmark"].map((slug) => entity(slug));

function deps(pool: EntityRecord[] = POOL, objects: Record<string, string> = {}) {
  const entities = { findActive: vi.fn().mockResolvedValue(pool) } as unknown as EntityRepository;
  const storage: ObjectStorage = {
    putObject: vi.fn(),
    getObject: vi.fn(async (key: string) => (key in objects ? Buffer.from(objects[key]) : null)),
    deleteObject: vi.fn(),
  };
  return { entities, storage, secret: SECRET, now: NOW };
}

describe("getClueImage", () => {
  beforeEach(() => clearClueImageCache());

  it("renders once and serves repeated requests of the same day from memory", async () => {
    const target = selectDailyEntity(POOL, { puzzleDate: "2026-07-01", mode: "borders", secret: SECRET })!;
    const dependencies = deps(POOL, { [target.media!.s3Key]: "image-bytes" });

    await getClueImage("borders", dependencies);
    const second = await getClueImage("borders", dependencies);

    expect(second).toEqual({ ok: true, image: Buffer.from("clue:image-bytes") });
    expect(dependencies.storage.getObject).toHaveBeenCalledTimes(1);
  });

  it("does not reuse a render on another day", async () => {
    const target = selectDailyEntity(POOL, { puzzleDate: "2026-07-01", mode: "borders", secret: SECRET })!;
    const dependencies = deps(POOL, { [target.media!.s3Key]: "image-bytes" });
    await getClueImage("borders", dependencies);

    await getClueImage("borders", { ...dependencies, now: new Date("2026-07-02T10:00:00Z") });

    expect(dependencies.storage.getObject).toHaveBeenCalledTimes(2);
  });

  it("serves the new image after an admin replaces it", async () => {
    const target = selectDailyEntity(POOL, { puzzleDate: "2026-07-01", mode: "borders", secret: SECRET })!;
    await getClueImage("borders", deps(POOL, { [target.media!.s3Key]: "old-bytes" }));

    const replaced = POOL.map((entry) =>
      entry.slug === target.slug ? { ...entry, media: { ...entry.media!, s3Key: "entities/new.webp" } } : entry,
    );
    const outcome = await getClueImage("borders", deps(replaced, { "entities/new.webp": "new-bytes" }));

    expect(outcome).toEqual({ ok: true, image: Buffer.from("clue:new-bytes") });
  });

  it("renders the stored image of today's borders target", async () => {
    const target = selectDailyEntity(POOL, { puzzleDate: "2026-07-01", mode: "borders", secret: SECRET })!;
    const dependencies = deps(POOL, { [target.media!.s3Key]: "image-bytes" });

    const outcome = await getClueImage("borders", dependencies);

    expect(outcome).toEqual({ ok: true, image: Buffer.from("clue:image-bytes") });
    expect(dependencies.storage.getObject).toHaveBeenCalledWith(target.media!.s3Key);
  });

  it("has no clue image for classic", async () => {
    const dependencies = deps();

    expect(await getClueImage("classic", dependencies)).toEqual({ ok: false, code: "UNSUPPORTED_MODE" });
    expect(dependencies.entities.findActive).not.toHaveBeenCalled();
  });

  it("reports no puzzle when no entity has an image", async () => {
    const outcome = await getClueImage("borders", deps(POOL.map((e) => ({ ...e, media: null }))));

    expect(outcome).toEqual({ ok: false, code: "NO_PUZZLE" });
  });

  it("reports a missing object when storage has no file for the target", async () => {
    expect(await getClueImage("borders", deps())).toEqual({ ok: false, code: "MISSING_IMAGE" });
  });
});
