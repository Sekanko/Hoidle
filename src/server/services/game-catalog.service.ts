import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import type { ClassicColumn, GuessOption } from "@/shared/guess.schema";

import { createMongoEntityRepository } from "../db/repositories/entity.repository";
import { createMongoGameConfigRepository } from "../db/repositories/game-config.repository";
import { isGuessable } from "./guess.service";

export const CATALOG_CACHE_TAGS = {
  gameConfig: "game-config",
  entities: "entities",
} as const;

/** Column headers for the classic table. Public data only, so it is safe to share across users. */
export async function getClassicColumns(): Promise<ClassicColumn[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_CACHE_TAGS.gameConfig);

  const attributes = await createMongoGameConfigRepository().getAttributes();
  return attributes.map(({ key, label, type }) => ({ key, label, type }));
}

/** Names for the guess autocomplete. Never includes anything that hints at the daily answer. */
export async function getGuessOptions(): Promise<GuessOption[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_CACHE_TAGS.entities);

  const entities = await createMongoEntityRepository().findActive();
  return entities
    .filter(isGuessable)
    .map(({ slug, name }) => ({ slug, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
}
