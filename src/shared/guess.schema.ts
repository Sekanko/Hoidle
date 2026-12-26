import { z } from "zod";

import type { AttributeType } from "./game-config.schema";
import { GAME_MODES } from "./game-modes";
import { SLUG_PATTERN } from "./slug";

export const COMPARISON_RESULTS = ["exact", "partial", "higher", "lower", "miss"] as const;

/** `higher` / `lower` describe the target relative to the guess: `higher` means the answer is greater. */
export type ComparisonResult = (typeof COMPARISON_RESULTS)[number];

export type AttributeValue = string | number | boolean | string[];

export const guessRequestSchema = z.strictObject({
  mode: z.enum(GAME_MODES),
  slug: z.string().max(120).regex(SLUG_PATTERN),
  /** Detect stale tabs only. The server always derives ownership from the current session. */
  expectedPlayerId: z.string().min(1).max(128).nullable().optional(),
});

export type GuessRequest = z.infer<typeof guessRequestSchema>;

export type GuessResponse = {
  /** Catalog version the guess was checked against; a newer one makes earlier rows outdated. */
  revision: number;
  /** Warsaw puzzle day the guess was checked against; lets the client detect a day change. */
  puzzleDate: string;
  correct: boolean;
  guess: { slug: string; name: string; values: Record<string, AttributeValue> };
  /** Per-attribute comparison; empty for modes without attributes (e.g. borders). */
  results: Record<string, ComparisonResult>;
};

export const GUESS_ERROR_CODES = [
  "INVALID_REQUEST", "PLAYER_CHANGED", "UNKNOWN_ENTITY", "NO_PUZZLE", "MAINTENANCE", "MODE_DISABLED", "INTERNAL",
] as const;

export type GuessErrorCode = (typeof GUESS_ERROR_CODES)[number];

export type GuessErrorResponse = { error: { code: GuessErrorCode; message: string } };

export type GuessOption = { slug: string; name: string };

export type ClassicColumn = { key: string; label: string; type: AttributeType };
