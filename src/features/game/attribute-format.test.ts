import { describe, expect, it } from "vitest";

import { formatAttributeValue, MISSING_VALUE, valueTextClass } from "./attribute-format";

describe("formatAttributeValue", () => {
  it.each([
    ["Fascist", "Fascist"],
    [35, "35"],
    [0, "0"],
    [true, "Yes"],
    [false, "No"],
    [["Europe"], "Europe"],
    [["Europe", "Asia"], "Europe, Asia"],
    [[], "None"],
  ] as const)("formats %j as %j", (value, expected) => {
    expect(formatAttributeValue(value as never)).toBe(expected);
  });

  it("marks values missing from the guess", () => {
    expect(formatAttributeValue(undefined)).toBe(MISSING_VALUE);
  });
});

describe("valueTextClass", () => {
  it("keeps short values large", () => {
    expect(valueTextClass("Europe")).toBe("text-lg");
    expect(valueTextClass("x".repeat(12))).toBe("text-lg");
  });

  it("steps the size down as the text grows", () => {
    expect(valueTextClass("x".repeat(13))).toContain("text-[15px]");
    expect(valueTextClass("x".repeat(25))).toContain("text-xs");
    expect(valueTextClass("x".repeat(49))).toContain("text-[10px]");
    expect(valueTextClass("x".repeat(73))).toContain("text-[9px]");
  });
});
