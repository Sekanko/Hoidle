// @vitest-environment node
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { connectToDatabase, disconnectFromDatabase } from "../connection";
import { deleteResultsOfUser, listWins, recordGuess } from "./results.repository";

const testUri = process.env.MONGODB_TEST_URI;

describe.skipIf(!testUri)("account results in MongoDB", () => {
  const day = "2026-12-15";
  const miss = {
    puzzleDate: day, correct: false, results: {},
    guess: { slug: "chile", name: "Chile", values: {} },
  };
  const win = { ...miss, correct: true, guess: { ...miss.guess, slug: "peru", name: "Peru" } };

  beforeAll(async () => {
    const uri = new URL(testUri!);
    uri.pathname = `/hoi4dle-results-test-${randomUUID()}`;
    process.env.MONGODB_URI = uri.toString();
    await connectToDatabase();
  });

  afterAll(async () => {
    const db = await connectToDatabase();
    await db.connection.dropDatabase();
    await disconnectFromDatabase();
  });

  it("counts concurrent unique guesses once and freezes the first winning attempt", async () => {
    const other = { ...miss, guess: { ...miss.guess, slug: "brazil" } };
    await Promise.all([miss, other, miss].map((guess) => recordGuess("a", "classic", guess)));
    expect(await listWins("a")).toEqual([]);
    await recordGuess("a", "classic", win);
    await recordGuess("a", "classic", win);
    await recordGuess("a", "classic", { ...miss, guess: { ...miss.guess, slug: "france" } });
    expect(await listWins("a")).toEqual([{ puzzleDate: day, mode: "classic", attempts: 3 }]);
  });

  it("separates accounts, modes and dates and lists only wins, newest first", async () => {
    await recordGuess("b", "classic", win);
    await recordGuess("b", "borders", miss);
    await recordGuess("b", "borders", win);
    await recordGuess("b", "classic", { ...win, puzzleDate: "2026-12-14" });
    expect(await listWins("b")).toEqual([
      { puzzleDate: day, mode: "borders", attempts: 2 },
      { puzzleDate: day, mode: "classic", attempts: 1 },
      { puzzleDate: "2026-12-14", mode: "classic", attempts: 1 },
    ]);
    expect(await listWins("c")).toEqual([]);
  });

  it("deletes one account's results and leaves the other", async () => {
    await recordGuess("b", "classic", win);
    await recordGuess("c", "classic", win);

    await deleteResultsOfUser("b");

    expect(await listWins("b")).toEqual([]);
    expect(await listWins("c")).toEqual([{ puzzleDate: day, mode: "classic", attempts: 1 }]);
  });
});
