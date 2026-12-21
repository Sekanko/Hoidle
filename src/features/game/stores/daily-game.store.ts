import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { GameMode } from "@/shared/game-modes";
import type { GuessResponse } from "@/shared/guess.schema";

export type GuessRow = Pick<GuessResponse, "correct" | "guess" | "results">;

export type DailyGameState = {
  /** Warsaw puzzle day the rows belong to; rows from another day are dropped. */
  puzzleDate: string | null;
  /** Newest guess first. */
  rows: GuessRow[];
};

type DailyGameActions = {
  syncPuzzleDate: (puzzleDate: string) => void;
  addGuess: (response: GuessResponse) => void;
};

export const initialDailyGameState: DailyGameState = { puzzleDate: null, rows: [] };

export function storageKeyFor(mode: GameMode, playerId?: string): string {
  return playerId ? `hoidle:${mode}:${playerId}` : `hoidle:${mode}`;
}

// skipHydration: the server renders an empty board, so localStorage is read only after mount
// via `persist.rehydrate()` to avoid a hydration mismatch.
export function createDailyGameStore(mode: GameMode, playerId?: string) {
  return create<DailyGameState & DailyGameActions>()(
    persist(
      (set) => ({
        ...initialDailyGameState,
        syncPuzzleDate: (puzzleDate) =>
          set((state) => (state.puzzleDate === puzzleDate ? state : { puzzleDate, rows: [] })),
        addGuess: ({ puzzleDate, correct, guess, results }) =>
          set((state) => {
            const rows = state.puzzleDate === puzzleDate ? state.rows : [];
            if (rows.some((row) => row.guess.slug === guess.slug)) return { puzzleDate, rows };
            return { puzzleDate, rows: [{ correct, guess, results }, ...rows] };
          }),
      }),
      {
        name: storageKeyFor(mode, playerId),
        version: 1,
        storage: createJSONStorage(() => localStorage),
        partialize: ({ puzzleDate, rows }) => ({ puzzleDate, rows }),
        skipHydration: true,
      },
    ),
  );
}

export type DailyGameStore = ReturnType<typeof createDailyGameStore>;

export const useClassicGameStore = createDailyGameStore("classic");
export const useBordersGameStore = createDailyGameStore("borders");

export const selectHasWon = (state: DailyGameState) => state.rows.some((row) => row.correct);
