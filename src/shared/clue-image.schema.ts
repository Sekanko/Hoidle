import { z } from "zod";

import { GAME_MODES, type GameMode } from "./game-modes";

export const CLUE_IMAGE_PATH = "/api/game/clue-image";

export const clueImageQuerySchema = z.object({ mode: z.enum(GAME_MODES) });

/**
 * `day` is ignored by the server; it only gives each puzzle day its own URL so a tab left
 * open past midnight loads the new clue instead of reusing the old image. `rev` does the same
 * after a catalog edit.
 */
export function clueImageUrl(mode: GameMode, puzzleDate: string, revision = 0): string {
  const query = new URLSearchParams({ mode, day: puzzleDate });
  if (revision > 0) query.set("rev", String(revision));
  return `${CLUE_IMAGE_PATH}?${query}`;
}
