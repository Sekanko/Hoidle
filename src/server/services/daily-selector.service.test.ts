// @vitest-environment node
import { describe, expect, it } from "vitest";

import { selectDailyEntity, type SelectableEntity } from "./daily-selector.service";

const SECRET = "test-secret";
const PUZZLE_DATE = "2026-07-01";
const DAY_START = "2026-06-30T22:00:00Z";

function entity(slug: string, overrides: Partial<SelectableEntity> = {}): SelectableEntity {
  return {
    slug,
    isActive: true,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    publishedAt: new Date("2026-01-01T00:00:00Z"),
    ...overrides,
  };
}

const pool = Array.from({ length: 20 }, (_, i) =>
  entity(`country-${String(i).padStart(2, "0")}`, {
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)),
  }),
);

const select = (
  entities: readonly SelectableEntity[],
  overrides: Partial<Parameters<typeof selectDailyEntity>[1]> = {},
) =>
  selectDailyEntity(entities, { puzzleDate: PUZZLE_DATE, mode: "classic", secret: SECRET, ...overrides });

function datesOf(year: number) {
  return Array.from({ length: 365 }, (_, i) =>
    new Date(Date.UTC(year, 0, 1 + i)).toISOString().slice(0, 10),
  );
}

describe("selectDailyEntity", () => {
  it("returns the same entity for the same date, mode and secret", () => {
    expect(select(pool)).toBe(select(pool));
  });

  it("does not depend on the input order", () => {
    const shuffled = [...pool].reverse();

    expect(select(shuffled)?.slug).toBe(select(pool)?.slug);
  });

  it("returns null when nothing is eligible", () => {
    expect(select([])).toBeNull();
    expect(select([entity("hidden", { isActive: false })])).toBeNull();
  });

  it("throws when the secret is empty", () => {
    expect(() => select(pool, { secret: "" })).toThrow();
  });

  it("rejects invalid puzzle dates", () => {
    expect(() => select(pool, { puzzleDate: "2026-02-30" })).toThrow(RangeError);
  });

  it("excludes inactive and unpublished entities", () => {
    const only = entity("only");
    const entities = [
      entity("inactive", { isActive: false }),
      entity("draft", { publishedAt: null }),
      only,
    ];

    expect(select(entities)).toBe(only);
  });

  it("requires publishedAt strictly before the start of the Warsaw puzzle day", () => {
    const atStart = entity("at-start", { publishedAt: new Date(DAY_START) });
    const justBefore = entity("just-before", {
      publishedAt: new Date(new Date(DAY_START).getTime() - 1),
    });

    expect(select([atStart])).toBeNull();
    expect(select([justBefore])).toBe(justBefore);
  });

  it("keeps the active puzzle when an entity is published during the day", () => {
    const before = select(pool);
    const addedMidDay = entity("added-mid-day", {
      createdAt: new Date("2025-01-01T00:00:00Z"),
      publishedAt: new Date("2026-07-01T10:00:00Z"),
    });

    expect(select([...pool, addedMidDay])?.slug).toBe(before?.slug);
  });

  it("includes an entity published the previous day", () => {
    const yesterday = entity("yesterday", {
      publishedAt: new Date("2026-06-30T12:00:00Z"),
    });

    expect(select([yesterday])).toBe(yesterday);
  });

  it("breaks createdAt ties by slug so equal timestamps stay deterministic", () => {
    const tied = ["b", "a", "c"].map((slug) => entity(slug));
    const picks = datesOf(2027).map((puzzleDate) => select(tied, { puzzleDate })?.slug);
    const reversedPicks = datesOf(2027).map(
      (puzzleDate) => select([...tied].reverse(), { puzzleDate })?.slug,
    );

    expect(reversedPicks).toEqual(picks);
  });

  it("picks independently per mode", () => {
    const differs = datesOf(2027).some(
      (puzzleDate) =>
        select(pool, { puzzleDate, mode: "classic" })?.slug !==
        select(pool, { puzzleDate, mode: "borders" })?.slug,
    );

    expect(differs).toBe(true);
  });

  it("changes the picks when the secret changes", () => {
    const picks = (secret: string) =>
      datesOf(2027).map((puzzleDate) => select(pool, { puzzleDate, secret })?.slug);

    expect(picks("other-secret")).not.toEqual(picks(SECRET));
  });

  it("spreads picks across the whole pool over a year", () => {
    const picked = new Set(datesOf(2027).map((puzzleDate) => select(pool, { puzzleDate })?.slug));

    expect(picked.size).toBe(pool.length);
  });
});
