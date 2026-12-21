import "server-only";

import type { GameMode } from "@/shared/game-modes";
import { getPuzzleDate } from "@/shared/puzzle-date";

import type {
  EntityMedia,
  EntityRecord,
  EntityRepository,
} from "../db/repositories/entity.repository";
import { selectDailyEntity } from "./daily-selector.service";

export type DailyPuzzleDeps = {
  entities: EntityRepository;
  secret: string;
  now: Date;
};

export type DailyPuzzle = {
  puzzleDate: string;
  /** Every active entity, so guesses can be matched against the whole catalog. */
  pool: EntityRecord[];
  target: EntityRecord | null;
};

export function hasMedia(entity: EntityRecord): entity is EntityRecord & { media: EntityMedia } {
  return entity.media !== null;
}

/**
 * Resolves today's target for a mode. Borders can only pick entities that have an image,
 * so attaching an image to an older entity mid-day may change that day's borders answer.
 */
export async function resolveDailyPuzzle(
  mode: GameMode,
  { entities, secret, now }: DailyPuzzleDeps,
): Promise<DailyPuzzle> {
  const puzzleDate = getPuzzleDate(now);
  const pool = await entities.findActive();
  const candidates = mode === "borders" ? pool.filter(hasMedia) : pool;
  const target = selectDailyEntity(candidates, { puzzleDate, mode, secret });
  return { puzzleDate, pool, target };
}
