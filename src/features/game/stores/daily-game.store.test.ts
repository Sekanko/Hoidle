import { beforeEach, describe, expect, it } from "vitest";

import type { GuessResponse } from "@/shared/guess.schema";

import {
  createDailyGameStore,
  storageKeyFor,
  initialDailyGameState,
  selectHasWon,
  useBordersGameStore,
  useClassicGameStore,
} from "./daily-game.store";

function response(slug: string, overrides: Partial<GuessResponse> = {}): GuessResponse {
  return {
    revision: 0,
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
  useClassicGameStore.setState(initialDailyGameState);
});

describe("useClassicGameStore", () => {
  it("keeps guest and account boards separate on a shared device", async () => {
    store().addGuess(response("chile", { correct: true }));
    const first = createDailyGameStore("classic", "first");
    await first.persist.rehydrate();
    expect(first.getState().rows).toEqual([]);
    first.getState().addGuess(response("poland"));
    const other = createDailyGameStore("classic", "second");
    await other.persist.rehydrate();
    expect(other.getState().rows).toEqual([]);
    const returning = createDailyGameStore("classic", "first");
    await returning.persist.rehydrate();
    expect(returning.getState().rows[0].guess.slug).toBe("poland");
  });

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

  it("drops rows checked against an older catalog, but not for a tab that is behind", () => {
    store().addGuess(response("poland"));
    store().syncPuzzleDate("2026-12-14", 2);
    expect(store()).toMatchObject({ revision: 2, rows: [] });

    store().addGuess(response("chile", { revision: 2 }));
    store().syncPuzzleDate("2026-12-14", 1);
    expect(slugs()).toEqual(["chile"]);

    store().addGuess(response("peru", { revision: 3 }));
    expect(slugs()).toEqual(["peru"]);
    expect(store().revision).toBe(3);
  });

  it("reports a win once a correct guess is stored", () => {
    store().addGuess(response("poland"));
    expect(selectHasWon(store())).toBe(false);

    store().addGuess(response("german-reich", { correct: true }));
    expect(selectHasWon(store())).toBe(true);
  });

  it("persists only the puzzle day, catalog revision and rows", () => {
    store().addGuess(response("poland"));

    const saved = JSON.parse(localStorage.getItem(storageKeyFor("classic")) ?? "null");
    expect(saved.state).toEqual({
      puzzleDate: "2026-12-14",
      revision: 0,
      rows: [{ correct: false, guess: { slug: "poland", name: "poland", values: {} }, results: {} }],
    });
  });

  it("keeps each mode's progress under its own key", () => {
    useBordersGameStore.setState(initialDailyGameState);

    store().addGuess(response("poland"));
    useBordersGameStore.getState().addGuess(response("chile"));

    expect(slugs()).toEqual(["poland"]);
    expect(useBordersGameStore.getState().rows.map((row) => row.guess.slug)).toEqual(["chile"]);
    expect(storageKeyFor("classic")).not.toBe(storageKeyFor("borders"));
    expect(localStorage.getItem(storageKeyFor("borders"))).toContain("chile");
    expect(localStorage.getItem(storageKeyFor("classic"))).not.toContain("chile");
  });

  it("restores saved progress on rehydrate", async () => {
    localStorage.setItem(
      storageKeyFor("classic"),
      JSON.stringify({
        state: { puzzleDate: "2026-12-14", rows: [{ correct: false, guess: { slug: "poland", name: "Poland", values: {} }, results: {} }] },
        version: 1,
      }),
    );

    await useClassicGameStore.persist.rehydrate();

    expect(slugs()).toEqual(["poland"]);
  });
});
