import { beforeEach, describe, expect, it } from "vitest";

import type { GuessResponse } from "@/shared/guess.schema";

import {
  CLASSIC_STORAGE_KEY,
  initialClassicGameState,
  selectHasWon,
  useClassicGameStore,
} from "./classic-game.store";

function response(slug: string, overrides: Partial<GuessResponse> = {}): GuessResponse {
  return {
    puzzleDate: "2026-12-14",
    correct: false,
    guess: { slug, name: slug, values: {} },
    results: {},
    ...overrides,
  };
}

const store = () => useClassicGameStore.getState();
const slugs = () => store().rows.map((row) => row.guess.slug);

beforeEach(() => {
  localStorage.clear();
  useClassicGameStore.setState(initialClassicGameState);
});

describe("useClassicGameStore", () => {
  it("adds guesses newest first and records the puzzle day", () => {
    store().addGuess(response("poland"));
    store().addGuess(response("german-reich"));

    expect(slugs()).toEqual(["german-reich", "poland"]);
    expect(store().puzzleDate).toBe("2026-12-14");
  });

  it("ignores a repeated guess for the same day", () => {
    store().addGuess(response("poland"));
    store().addGuess(response("poland"));

    expect(slugs()).toEqual(["poland"]);
  });

  it("starts over when a guess belongs to a new puzzle day", () => {
    store().addGuess(response("poland"));
    store().addGuess(response("german-reich", { puzzleDate: "2026-12-15" }));

    expect(slugs()).toEqual(["german-reich"]);
    expect(store().puzzleDate).toBe("2026-12-15");
  });

  it("clears rows when the puzzle day changes", () => {
    store().addGuess(response("poland"));

    store().syncPuzzleDate("2026-12-15");

    expect(store()).toMatchObject({ puzzleDate: "2026-12-15", rows: [] });
  });

  it("keeps rows when the puzzle day is unchanged", () => {
    store().addGuess(response("poland"));

    store().syncPuzzleDate("2026-12-14");

    expect(slugs()).toEqual(["poland"]);
  });

  it("reports a win once a correct guess is stored", () => {
    store().addGuess(response("poland"));
    expect(selectHasWon(store())).toBe(false);

    store().addGuess(response("german-reich", { correct: true }));
    expect(selectHasWon(store())).toBe(true);
  });

  it("persists only the puzzle day and rows", () => {
    store().addGuess(response("poland"));

    const saved = JSON.parse(localStorage.getItem(CLASSIC_STORAGE_KEY) ?? "null");
    expect(saved.state).toEqual({
      puzzleDate: "2026-12-14",
      rows: [{ correct: false, guess: { slug: "poland", name: "poland", values: {} }, results: {} }],
    });
  });

  it("restores saved progress on rehydrate", async () => {
    localStorage.setItem(
      CLASSIC_STORAGE_KEY,
      JSON.stringify({
        state: { puzzleDate: "2026-12-14", rows: [{ correct: false, guess: { slug: "poland", name: "Poland", values: {} }, results: {} }] },
        version: 1,
      }),
    );

    await useClassicGameStore.persist.rehydrate();

    expect(slugs()).toEqual(["poland"]);
  });
});
