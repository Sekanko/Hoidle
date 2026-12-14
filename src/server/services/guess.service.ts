import "server-only";

import type { AttributeDefinition } from "@/shared/game-config.schema";
import type { GameMode } from "@/shared/game-modes";
import type { AttributeValue, GuessRequest, GuessResponse } from "@/shared/guess.schema";
import { getPuzzleDate } from "@/shared/puzzle-date";

import type { EntityRecord, EntityRepository } from "../db/repositories/entity.repository";
import type { GameConfigRepository } from "../db/repositories/game-config.repository";
import { selectDailyEntity } from "./daily-selector.service";
import { evaluateGuess } from "./guess-comparator.service";

export type GuessServiceDeps = {
  entities: EntityRepository;
  gameConfig: GameConfigRepository;
  secret: string;
  now: Date;
};

export type GuessOutcome =
  | { ok: true; response: GuessResponse }
  | { ok: false; code: "UNKNOWN_ENTITY" | "NO_PUZZLE" };

/** Entities players can type into the guess form. */
export function isGuessable(entity: Pick<EntityRecord, "isActive" | "publishedAt">): boolean {
  return entity.isActive && entity.publishedAt !== null;
}

export async function submitGuess(
  { mode, slug }: GuessRequest,
  { entities, gameConfig, secret, now }: GuessServiceDeps,
): Promise<GuessOutcome> {
  const puzzleDate = getPuzzleDate(now);
  const [pool, definitions] = await Promise.all([
    entities.findActive(),
    definitionsFor(mode, gameConfig),
  ]);

  const guess = pool.find((entity) => entity.slug === slug);
  if (!guess || !isGuessable(guess)) return { ok: false, code: "UNKNOWN_ENTITY" };

  const target = selectDailyEntity(pool, { puzzleDate, mode, secret });
  if (!target) return { ok: false, code: "NO_PUZZLE" };

  const { correct, results } = evaluateGuess(definitions, guess, target);
  return {
    ok: true,
    response: {
      puzzleDate,
      correct,
      guess: { slug: guess.slug, name: guess.name, values: pickValues(definitions, guess) },
      results,
    },
  };
}

async function definitionsFor(
  mode: GameMode,
  gameConfig: GameConfigRepository,
): Promise<AttributeDefinition[]> {
  return mode === "classic" ? gameConfig.getAttributes() : [];
}

/** Only the guessed entity's values for currently defined attributes leave the server. */
function pickValues(
  definitions: readonly AttributeDefinition[],
  entity: EntityRecord,
): Record<string, AttributeValue> {
  const values: Record<string, AttributeValue> = {};
  for (const { key } of definitions) {
    const value = entity.attributes[key];
    if (isAttributeValue(value)) values[key] = value;
  }
  return values;
}

function isAttributeValue(value: unknown): value is AttributeValue {
  return (
    typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value)) ||
    (Array.isArray(value) && value.every((item) => typeof item === "string"))
  );
}
