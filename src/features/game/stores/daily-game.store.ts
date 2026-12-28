import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { GameMode } from "@/shared/game-modes";
import type { GuessResponse } from "@/shared/guess.schema";

export type GuessRow = Pick<GuessResponse, "correct" | "guess" | "results">;

export type DailyGameState = {
  /** Warsaw puzzle day the rows belong to; rows from another day are dropped. */
  puzzleDate: string | null;
  /** Catalog version the rows were checked against; rows from an older one are dropped. */
  revision: number;
  /** Newest guess first. */
  rows: GuessRow[];
};

type DailyGameActions = {
  syncPuzzleDate: (puzzleDate: string, revision?: number) => void;
  addGuess: (response: GuessResponse) => void;
};

export const initialDailyGameState: DailyGameState = { puzzleDate: null, revision: 0, rows: [] };

export function storageKeyFor(mode: GameMode, playerId?: string): string {
  return playerId ? `hoidle:${mode}:${playerId}` : `hoidle:${mode}`;
}

function isCurrent(state: DailyGameState, puzzleDate: string, revision: number) {
  return state.puzzleDate === puzzleDate && revision <= state.revision;
}

// skipHydration: the server renders an empty board, so localStorage is read only after mount
// via `persist.rehydrate()` to avoid a hydration mismatch.
export function createDailyGameStore(mode: GameMode, playerId?: string) {
  return create<DailyGameState & DailyGameActions>()(
    persist(
      (set) => ({
        ...initialDailyGameState,
        // A tab loaded before an edit may pass an older revision than the board already has.
        syncPuzzleDate: (puzzleDate, revision = 0) =>
          set((state) => isCurrent(state, puzzleDate, revision)
            ? state
            : { puzzleDate, revision: Math.max(revision, state.revision), rows: [] }),
        addGuess: ({ puzzleDate, revision, correct, guess, results }) =>
          set((state) => {
            const rows = isCurrent(state, puzzleDate, revision) ? state.rows : [];
            if (rows.some((row) => row.guess.slug === guess.slug)) return { puzzleDate, revision, rows };
            return { puzzleDate, revision, rows: [{ correct, guess, results }, ...rows] };
          }),
      }),
      {
        name: storageKeyFor(mode, playerId),
        version: 1,
        storage: createJSONStorage(() => localStorage),
        partialize: ({ puzzleDate, revision, rows }) => ({ puzzleDate, revision, rows }),
        skipHydration: true,
      },
    ),
  );
}

export type DailyGameStore = ReturnType<typeof createDailyGameStore>;

export const useClassicGameStore = createDailyGameStore("classic");
export const useBordersGameStore = createDailyGameStore("borders");

export const selectHasWon = (state: DailyGameState) => state.rows.some((row) => row.correct);
