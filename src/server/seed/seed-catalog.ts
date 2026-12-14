import "server-only";

import type { EntityRepository, UpsertSummary } from "../db/repositories/entity.repository";
import type { GameConfigRepository } from "../db/repositories/game-config.repository";
import { parseCountriesCsv } from "./countries-csv";

/** Legacy countries were already live, so they count as published long before any puzzle day. */
export const LEGACY_PUBLISHED_AT = new Date("2025-01-01T00:00:00Z");

export type SeedCatalogDeps = {
  gameConfig: GameConfigRepository;
  entities: EntityRepository;
};

export type SeedCatalogSummary = UpsertSummary & { attributes: number; countries: number };

export async function seedCatalog(
  csvText: string,
  { gameConfig, entities }: SeedCatalogDeps,
): Promise<SeedCatalogSummary> {
  const parsed = parseCountriesCsv(csvText);

  await gameConfig.saveAttributes(parsed.attributes);
  const summary = await entities.upsertBySlug(
    parsed.countries.map((country, index) => ({
      ...country,
      // One second apart keeps the CSV order stable for the daily selector.
      createdAt: new Date(LEGACY_PUBLISHED_AT.getTime() + index * 1_000),
      publishedAt: LEGACY_PUBLISHED_AT,
    })),
  );

  return {
    ...summary,
    attributes: parsed.attributes.length,
    countries: parsed.countries.length,
  };
}
