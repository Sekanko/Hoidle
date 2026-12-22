"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import type { GameMode } from "@/shared/game-modes";
import type { GuessOption } from "@/shared/guess.schema";
import { getPuzzleDate } from "@/shared/puzzle-date";

import { postGuess } from "../post-guess";
import { createDailyGameStore, type DailyGameStore, selectHasWon } from "../stores/daily-game.store";

/**
 * Shared game loop: restores saved progress after mount, clears it when the Warsaw day changes,
 * sends guesses to the BFF and tracks which new row is still animating in.
 */
export function useDailyGame(
  mode: GameMode,
  guestStore: DailyGameStore,
  pageRevision: number,
  playerId?: string,
) {
  const router = useRouter();
  const store = useMemo(
    () => playerId ? createDailyGameStore(mode, playerId) : guestStore,
    [mode, playerId, guestStore],
  );
  const rows = store((state) => state.rows);
  const puzzleDate = store((state) => state.puzzleDate);
  const revision = store((state) => state.revision);
  const hasWon = store(selectHasWon);
  const addGuess = store((state) => state.addGuess);

  const inFlight = useRef(false);
  const [hydrated, setHydrated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [animatingSlug, setAnimatingSlug] = useState<string | null>(null);

  useEffect(() => {
    const syncDay = () => store.getState().syncPuzzleDate(getPuzzleDate(new Date()), pageRevision);

    let active = true;
    void Promise.resolve(store.persist.rehydrate()).then(() => {
      if (!active) return;
      syncDay();
      setHydrated(true);
    });

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") syncDay();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [store, pageRevision]);

  const guessedSlugs = useMemo(() => new Set(rows.map((row) => row.guess.slug)), [rows]);

  const submitGuess = async (option: GuessOption) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setError(null);
    const result = await postGuess({ mode, slug: option.slug, expectedPlayerId: playerId ?? null });
    inFlight.current = false;

    if (!result.ok) {
      setError(result.message);
      return;
    }
    setAnimatingSlug(result.response.guess.slug);
    addGuess(result.response);
    // The catalog was edited after this page loaded; fetch the current columns and countries.
    if (result.response.revision !== pageRevision) router.refresh();
  };

  return {
    rows,
    puzzleDate,
    revision,
    hasWon,
    hydrated,
    error,
    guessedSlugs,
    animatingSlug,
    /** True once the winning row has finished animating in (or was restored from storage). */
    showWinBanner: hasWon && animatingSlug === null,
    submitGuess,
    finishAnimation: () => setAnimatingSlug(null),
  };
}
