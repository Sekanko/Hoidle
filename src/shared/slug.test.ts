import { describe, expect, it } from "vitest";

import { SLUG_PATTERN, slugify } from "./slug";

describe("slugify", () => {
  it.each([
    ["Kingdom of Afghanistan", "kingdom-of-afghanistan"],
    ["Sultanate of Aussa", "sultanate-of-aussa"],
    ["Union of South Africa", "union-of-south-africa"],
    ["Czechosłowacja", "czechoslowacja"],
    ["Łotwa", "lotwa"],
    ["Côte d'Ivoire", "cote-d-ivoire"],
    ["  Second  Brazilian--Republic  ", "second-brazilian-republic"],
    ["U.S.A.", "u-s-a"],
  ])("turns %j into %j", (input, expected) => {
    expect(slugify(input)).toBe(expected);
    expect(slugify(input)).toMatch(SLUG_PATTERN);
  });

  it("returns an empty string when nothing alphanumeric remains", () => {
    expect(slugify("--- !!! ---")).toBe("");
  });
});
