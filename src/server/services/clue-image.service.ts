import "server-only";

import type { GameMode } from "@/shared/game-modes";

import type { ObjectStorage } from "../storage/object-storage";
import { type DailyPuzzleDeps, resolveDailyPuzzle } from "./daily-puzzle.service";
import { renderClueImage } from "./image-processor.service";

export type ClueImageDeps = DailyPuzzleDeps & { storage: ObjectStorage };

export type ClueImageOutcome =
  | { ok: true; image: Buffer }
  | { ok: false; code: "UNSUPPORTED_MODE" | "NO_PUZZLE" | "MISSING_IMAGE" };

const MODES_WITH_CLUE_IMAGE: ReadonlySet<GameMode> = new Set(["borders"]);

export async function getClueImage(mode: GameMode, deps: ClueImageDeps): Promise<ClueImageOutcome> {
  if (!MODES_WITH_CLUE_IMAGE.has(mode)) return { ok: false, code: "UNSUPPORTED_MODE" };

  const { target } = await resolveDailyPuzzle(mode, deps);
  if (!target?.media) return { ok: false, code: "NO_PUZZLE" };

  const stored = await deps.storage.getObject(target.media.s3Key);
  if (!stored) return { ok: false, code: "MISSING_IMAGE" };

  return { ok: true, image: await renderClueImage(stored) };
}
