import { describe, expect, it } from "vitest";

import { streaks } from "./streaks";

describe("daily win streaks", () => {
  it("starts both counters at zero", () => {
    expect(streaks([], "2026-12-15")).toEqual({ current: 0, longest: 0 });
  });

  it("counts both modes once per day and keeps yesterday's run across the DST switch", () => {
    expect(streaks(["2026-03-29", "2026-03-28", "2026-03-29"], "2026-03-30"))
      .toEqual({ current: 2, longest: 2 });
  });

  it("resets after missing a full day without losing the record", () => {
    const days = ["2025-12-31", "2026-01-01"];
    expect(streaks(days, "2026-01-03")).toEqual({ current: 0, longest: 2 });
    expect(streaks([...days, "2026-01-03"], "2026-01-03")).toEqual({ current: 1, longest: 2 });
  });
});
