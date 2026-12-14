import "server-only";

import { createHmac } from "node:crypto";

import type { GameMode } from "@/shared/game-modes";
import { getPuzzleDayStart } from "@/shared/puzzle-date";

export type SelectableEntity = {
  slug: string;
  isActive: boolean;
  createdAt: Date;
  publishedAt: Date | null;
};

export type DailySelectionInput = {
  puzzleDate: string;
  mode: GameMode;
  secret: string;
};

/**
 * Deterministically picks the daily target. Only entities published before the puzzle day
 * started are eligible, so entities added during the day cannot shift the active puzzle.
 */
export function selectDailyEntity<T extends SelectableEntity>(
  entities: readonly T[],
  { puzzleDate, mode, secret }: DailySelectionInput,
): T | null {
  if (!secret) throw new Error("Daily seed secret must not be empty");

  const dayStart = getPuzzleDayStart(puzzleDate).getTime();
  const eligible = entities
    .filter(
      (entity) =>
        entity.isActive &&
        entity.publishedAt !== null &&
        entity.publishedAt.getTime() < dayStart,
    )
    .sort(
      (a, b) =>
        a.createdAt.getTime() - b.createdAt.getTime() || compareSlugs(a.slug, b.slug),
    );

  if (eligible.length === 0) return null;
  return eligible[seedIndex(`${puzzleDate}:${mode}`, secret, eligible.length)];
}

function compareSlugs(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function seedIndex(seed: string, secret: string, size: number): number {
  const digest = createHmac("sha256", secret).update(seed).digest();
  return Number(digest.readBigUInt64BE(0) % BigInt(size));
}
