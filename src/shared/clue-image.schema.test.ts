import { describe, expect, it } from "vitest";

import { clueImageQuerySchema, clueImageUrl } from "./clue-image.schema";

describe("clueImageUrl", () => {
  it("builds a per-day URL for the clue image endpoint", () => {
    expect(clueImageUrl("borders", "2026-12-15")).toBe(
      "/api/game/clue-image?mode=borders&day=2026-12-15",
    );
  });

  it("changes after a catalog edit", () => {
    expect(clueImageUrl("borders", "2026-12-15", 3)).toBe(
      "/api/game/clue-image?mode=borders&day=2026-12-15&rev=3",
    );
  });

  it("changes when the puzzle day changes", () => {
    expect(clueImageUrl("borders", "2026-12-15")).not.toBe(clueImageUrl("borders", "2026-12-16"));
  });
});

describe("clueImageQuerySchema", () => {
  it("accepts known modes and ignores extra parameters", () => {
    expect(clueImageQuerySchema.parse({ mode: "borders", day: "x" })).toEqual({ mode: "borders" });
  });

  it("rejects unknown or missing modes", () => {
    expect(clueImageQuerySchema.safeParse({ mode: "quiz" }).success).toBe(false);
    expect(clueImageQuerySchema.safeParse({}).success).toBe(false);
  });
});
