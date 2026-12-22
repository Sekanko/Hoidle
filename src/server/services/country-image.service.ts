import "server-only";

import { randomUUID } from "node:crypto";

import type { EntityRepository } from "../db/repositories/entity.repository";
import type { ObjectStorage } from "../storage/object-storage";
import { toStoredWebp, WEBP_CONTENT_TYPE } from "./image-processor.service";

const CROP_FOCUS = { x: 0.5, y: 0.5, rotation: 0 };

type ImageDeps = {
  entities: Pick<EntityRepository, "findBySlug" | "setMedia">;
  storage: ObjectStorage;
  newKey?: () => string;
};

export async function replaceCountryImage(
  slug: string,
  input: Buffer,
  { entities, storage, newKey = () => `entities/${randomUUID()}.webp` }: ImageDeps,
) {
  const country = await entities.findBySlug(slug);
  if (!country) return { ok: false as const, message: "This country no longer exists." };

  let stored: Buffer;
  try {
    stored = await toStoredWebp(input);
  } catch {
    return { ok: false as const, message: "That file is not a usable image." };
  }

  const key = newKey();
  await storage.putObject(key, stored, WEBP_CONTENT_TYPE);
  if (!(await entities.setMedia(slug, { s3Key: key, cropFocus: CROP_FOCUS }))) {
    await storage.deleteObject(key);
    return { ok: false as const, message: "This country no longer exists." };
  }
  if (country.media && country.media.s3Key !== key) {
    // The new image is already live; a leftover object must not turn the upload into an error.
    await storage.deleteObject(country.media.s3Key).catch((error: unknown) => {
      console.error("Could not delete the previous border image", error);
    });
  }
  return { ok: true as const, message: "Border image saved." };
}
