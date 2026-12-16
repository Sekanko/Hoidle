// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import type { EntityRecord } from "../db/repositories/entity.repository";
import type { ObjectStorage } from "../storage/object-storage";
import type { CountryRow } from "./countries-csv";
import { DEFAULT_CROP_FOCUS, seedMedia } from "./seed-media";

vi.mock("../services/image-processor.service", () => ({
  WEBP_CONTENT_TYPE: "image/webp",
  toStoredWebp: vi.fn(async (input: Buffer) => Buffer.concat([Buffer.from("webp:"), input])),
}));

function country(slug: string, imageFile?: string): CountryRow {
  return { name: slug, slug, attributes: {}, ...(imageFile && { imageFile }) };
}

function record(slug: string, media: EntityRecord["media"] = null): EntityRecord {
  return {
    name: slug,
    slug,
    attributes: {},
    media,
    isActive: true,
    createdAt: new Date(0),
    publishedAt: new Date(0),
  };
}

function setup(existing: EntityRecord[], files: Record<string, string>) {
  const bySlug = new Map(existing.map((e) => [e.slug, e]));
  const entities = {
    findBySlug: vi.fn(async (slug: string) => bySlug.get(slug) ?? null),
    setMedia: vi.fn().mockResolvedValue(true),
  };
  const storage: ObjectStorage = { putObject: vi.fn(), getObject: vi.fn(), deleteObject: vi.fn() };
  const readImage = vi.fn(async (name: string) => (name in files ? Buffer.from(files[name]) : null));
  let counter = 0;
  const newKey = () => `entities/key-${++counter}.webp`;
  return { entities, storage, readImage, newKey };
}

describe("seedMedia", () => {
  it("converts and uploads images for entities without media", async () => {
    const deps = setup([record("poland")], { "Polska.png": "png-bytes" });

    const summary = await seedMedia([country("poland", "Polska.png")], deps);

    expect(summary).toEqual({ uploaded: 1, skipped: 0, missing: [] });
    expect(deps.storage.putObject).toHaveBeenCalledWith(
      "entities/key-1.webp",
      Buffer.from("webp:png-bytes"),
      "image/webp",
    );
    expect(deps.entities.setMedia).toHaveBeenCalledWith("poland", {
      s3Key: "entities/key-1.webp",
      cropFocus: DEFAULT_CROP_FOCUS,
    });
  });

  it("keeps existing media so re-runs do not upload duplicates", async () => {
    const media = { s3Key: "entities/existing.webp", cropFocus: { x: 0.2, y: 0.3, rotation: 0 } };
    const deps = setup([record("poland", media)], { "Polska.png": "png-bytes" });

    const summary = await seedMedia([country("poland", "Polska.png")], deps);

    expect(summary).toEqual({ uploaded: 0, skipped: 1, missing: [] });
    expect(deps.storage.putObject).not.toHaveBeenCalled();
    expect(deps.entities.setMedia).not.toHaveBeenCalled();
  });

  it("skips countries that are not in the database", async () => {
    const deps = setup([], { "Polska.png": "png-bytes" });

    expect(await seedMedia([country("poland", "Polska.png")], deps)).toEqual({
      uploaded: 0,
      skipped: 1,
      missing: [],
    });
  });

  it("reports image files that cannot be found", async () => {
    const deps = setup([record("poland")], {});

    const summary = await seedMedia([country("poland", "Polska.png")], deps);

    expect(summary).toEqual({ uploaded: 0, skipped: 0, missing: ["Polska.png"] });
    expect(deps.entities.setMedia).not.toHaveBeenCalled();
  });

  it("ignores countries without an image file", async () => {
    const deps = setup([record("poland")], {});

    expect(await seedMedia([country("poland")], deps)).toEqual({ uploaded: 0, skipped: 0, missing: [] });
    expect(deps.entities.findBySlug).not.toHaveBeenCalled();
  });

  it("uses a fresh random key per upload by default", async () => {
    const deps = setup([record("poland"), record("chile")], { "a.png": "a", "b.png": "b" });

    await seedMedia([country("poland", "a.png"), country("chile", "b.png")], { ...deps, newKey: undefined });

    const keys = vi.mocked(deps.storage.putObject).mock.calls.map(([key]) => key);
    expect(keys).toHaveLength(2);
    keys.forEach((key) => expect(key).toMatch(/^entities\/[0-9a-f-]{36}\.webp$/));
    expect(keys[0]).not.toBe(keys[1]);
  });
});
