import "server-only";

import { randomUUID } from "node:crypto";

import type { EntityMedia, EntityRepository } from "../db/repositories/entity.repository";
import { toStoredWebp, WEBP_CONTENT_TYPE } from "../services/image-processor.service";
import type { ObjectStorage } from "../storage/object-storage";
import type { CountryRow } from "./countries-csv";

export const DEFAULT_CROP_FOCUS: EntityMedia["cropFocus"] = { x: 0.5, y: 0.5, rotation: 0 };

export type SeedMediaDeps = {
  entities: Pick<EntityRepository, "findBySlug" | "setMedia">;
  storage: ObjectStorage;
  /** Resolves to `null` when the source image cannot be found. */
  readImage: (fileName: string) => Promise<Buffer | null>;
  newKey?: () => string;
};

export type SeedMediaSummary = { uploaded: number; skipped: number; missing: string[] };

/**
 * Uploads legacy images for entities that have none yet, so re-running the seed neither
 * duplicates objects nor replaces images set later (e.g. by an admin).
 */
export async function seedMedia(
  countries: readonly CountryRow[],
  { entities, storage, readImage, newKey = () => `entities/${randomUUID()}.webp` }: SeedMediaDeps,
): Promise<SeedMediaSummary> {
  const summary: SeedMediaSummary = { uploaded: 0, skipped: 0, missing: [] };

  for (const { slug, imageFile } of countries) {
    if (!imageFile) continue;

    const existing = await entities.findBySlug(slug);
    if (!existing || existing.media) {
      summary.skipped += 1;
      continue;
    }

    const source = await readImage(imageFile);
    if (!source) {
      summary.missing.push(imageFile);
      continue;
    }

    const key = newKey();
    await storage.putObject(key, await toStoredWebp(source), WEBP_CONTENT_TYPE);
    await entities.setMedia(slug, { s3Key: key, cropFocus: DEFAULT_CROP_FOCUS });
    summary.uploaded += 1;
  }

  return summary;
}
