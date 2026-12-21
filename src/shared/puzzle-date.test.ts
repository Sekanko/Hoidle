import { describe, expect, it } from "vitest";

import { getPuzzleDate, getPuzzleDayStart } from "./puzzle-date";

describe("getPuzzleDate", () => {
  it("switches day at Warsaw midnight in winter (UTC+1)", () => {
    expect(getPuzzleDate(new Date("2026-01-15T22:59:59Z"))).toBe("2026-01-15");
    expect(getPuzzleDate(new Date("2026-01-15T23:00:00Z"))).toBe("2026-01-16");
  });

  it("switches day at Warsaw midnight in summer (UTC+2)", () => {
    expect(getPuzzleDate(new Date("2026-07-15T21:59:59Z"))).toBe("2026-07-15");
    expect(getPuzzleDate(new Date("2026-07-15T22:00:00Z"))).toBe("2026-07-16");
  });

  it("rolls over the year in Warsaw before UTC does", () => {
    expect(getPuzzleDate(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
  });
});

describe("getPuzzleDayStart", () => {
  it.each([
    ["2026-01-16", "2026-01-15T23:00:00.000Z"],
    ["2026-07-01", "2026-06-30T22:00:00.000Z"],
    ["2026-03-29", "2026-03-28T23:00:00.000Z"],
    ["2026-03-30", "2026-03-29T22:00:00.000Z"],
    ["2026-10-25", "2026-10-24T22:00:00.000Z"],
    ["2026-10-26", "2026-10-25T23:00:00.000Z"],
    ["2028-02-29", "2028-02-28T23:00:00.000Z"],
  ])("starts %s at %s", (puzzleDate, expected) => {
    expect(getPuzzleDayStart(puzzleDate).toISOString()).toBe(expected);
  });

  it("round-trips with getPuzzleDate", () => {
    const start = getPuzzleDayStart("2026-03-29");

    expect(getPuzzleDate(start)).toBe("2026-03-29");
    expect(getPuzzleDate(new Date(start.getTime() - 1))).toBe("2026-03-28");
  });

  it.each(["2026-1-5", "2026-02-30", "2026-13-01", "not-a-date", ""])(
    "rejects invalid date %j",
    (input) => {
      expect(() => getPuzzleDayStart(input)).toThrow(RangeError);
    },
  );
});
