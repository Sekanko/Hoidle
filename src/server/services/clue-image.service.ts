import "server-only";

import type { GameMode } from "@/shared/game-modes";

import type { ObjectStorage } from "../storage/object-storage";
import { type DailyPuzzleDeps, resolveDailyPuzzle } from "./daily-puzzle.service";
import { renderClueImage } from "./image-processor.service";

export type ClueImageDeps = DailyPuzzleDeps & { storage: ObjectStorage };

export type ClueImageOutcome =
  | { ok: true; image: Buffer }
  | { ok: false; code: "UNSUPPORTED_MODE" | "NO_PUZZLE" | "MISSING_IMAGE" };

/** Rendered clues kept in memory; one per day and mode is in use, so a handful is plenty. */
const RENDER_CACHE_SIZE = 4;

// Keyed by puzzle date, mode and the stored object's key. Replacing a country's image creates a new
// object key, so an edited image can never be served from here, and a new day never reuses yesterday's clue.
const cacheHolder = globalThis as typeof globalThis & { __hoidleClueImages?: Map<string, Buffer> };
const renderCache = (cacheHolder.__hoidleClueImages ??= new Map<string, Buffer>());

export function clearClueImageCache(): void {
  renderCache.clear();
}

const MODES_WITH_CLUE_IMAGE: ReadonlySet<GameMode> = new Set(["borders"]);

export async function getClueImage(mode: GameMode, deps: ClueImageDeps): Promise<ClueImageOutcome> {
  if (!MODES_WITH_CLUE_IMAGE.has(mode)) return { ok: false, code: "UNSUPPORTED_MODE" };

  const { puzzleDate, target } = await resolveDailyPuzzle(mode, deps);
  if (!target?.media) return { ok: false, code: "NO_PUZZLE" };

  const cacheKey = `${puzzleDate}|${mode}|${target.media.s3Key}`;
  const cached = renderCache.get(cacheKey);
  if (cached) {
    renderCache.delete(cacheKey); // refresh recency
    renderCache.set(cacheKey, cached);
    return { ok: true, image: cached };
  }

  const stored = await deps.storage.getObject(target.media.s3Key);
  if (!stored) return { ok: false, code: "MISSING_IMAGE" };

  const image = await renderClueImage(stored);
  for (const key of renderCache.keys()) {
    if (!key.startsWith(`${puzzleDate}|`)) renderCache.delete(key);
  }
  renderCache.set(cacheKey, image);
  while (renderCache.size > RENDER_CACHE_SIZE) renderCache.delete(renderCache.keys().next().value!);
  return { ok: true, image };
}
