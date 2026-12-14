import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { GuessResponse } from "@/shared/guess.schema";

export type ClassicRow = Pick<GuessResponse, "correct" | "guess" | "results">;

type ClassicGameState = {
  /** Warsaw puzzle day the rows belong to; rows from another day are dropped. */
  puzzleDate: string | null;
  /** Newest guess first. */
  rows: ClassicRow[];
};

type ClassicGameActions = {
  syncPuzzleDate: (puzzleDate: string) => void;
  addGuess: (response: GuessResponse) => void;
};

export const CLASSIC_STORAGE_KEY = "hoidle:classic";

export const initialClassicGameState: ClassicGameState = { puzzleDate: null, rows: [] };

// skipHydration: the server renders an empty board, so localStorage is read only after mount
// via `persist.rehydrate()` to avoid a hydration mismatch.
export const useClassicGameStore = create<ClassicGameState & ClassicGameActions>()(
  persist(
    (set) => ({
      ...initialClassicGameState,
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
      name: CLASSIC_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ puzzleDate, rows }) => ({ puzzleDate, rows }),
      skipHydration: true,
    },
  ),
);

export const selectHasWon = (state: ClassicGameState) => state.rows.some((row) => row.correct);
