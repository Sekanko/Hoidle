// @vitest-environment node
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

import type { EntityRepository } from "../db/repositories/entity.repository";
import type { ObjectStorage } from "../storage/object-storage";
import { replaceCountryImage } from "./country-image.service";

const png = () =>
  sharp({ create: { width: 4, height: 4, channels: 3, background: "red" } }).png().toBuffer();

function deps(media: { s3Key: string } | null = { s3Key: "entities/old.webp" }) {
  const entities = {
    findBySlug: vi.fn().mockResolvedValue({ slug: "chile", media }),
    setMedia: vi.fn().mockResolvedValue(true),
  } as unknown as Pick<EntityRepository, "findBySlug" | "setMedia">;
  const storage: ObjectStorage = {
    putObject: vi.fn(), getObject: vi.fn(), deleteObject: vi.fn().mockResolvedValue(undefined),
  };
  return { entities, storage };
}

describe("replaceCountryImage", () => {
  it("stores a new WebP and removes the previous border image", async () => {
    const { entities, storage } = deps();

    const result = await replaceCountryImage("chile", await png(), {
      entities, storage, newKey: () => "entities/new.webp",
    });

    expect(result).toEqual({ ok: true, message: "Border image saved." });
    expect(storage.putObject).toHaveBeenCalledWith("entities/new.webp", expect.any(Buffer), "image/webp");
    expect(entities.setMedia).toHaveBeenCalledWith("chile", {
      s3Key: "entities/new.webp",
      cropFocus: { x: 0.5, y: 0.5, rotation: 0 },
    });
    expect(storage.deleteObject).toHaveBeenCalledWith("entities/old.webp");
  });

  it("still succeeds when the previous object cannot be deleted", async () => {
    const { entities, storage } = deps();
    vi.mocked(storage.deleteObject).mockRejectedValue(new Error("AccessDenied"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await replaceCountryImage("chile", await png(), { entities, storage })).toMatchObject({ ok: true });
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it("rejects a missing country and an unreadable file without storing anything", async () => {
    const missing = deps();
    vi.mocked(missing.entities.findBySlug).mockResolvedValue(null);
    expect(await replaceCountryImage("chile", await png(), missing)).toMatchObject({ ok: false });

    const broken = deps(null);
    expect(await replaceCountryImage("chile", Buffer.from("not an image"), broken)).toMatchObject({ ok: false });
    expect(broken.storage.putObject).not.toHaveBeenCalled();
  });
});
