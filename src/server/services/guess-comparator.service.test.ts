// @vitest-environment node
import { describe, expect, it } from "vitest";

import type { AttributeDefinition } from "@/shared/game-config.schema";

import { compareAttribute, evaluateGuess } from "./guess-comparator.service";

const attr = (
  key: string,
  type: AttributeDefinition["type"],
  order = 0,
): AttributeDefinition => ({ key, label: key, type, order });

describe("compareAttribute", () => {
  describe("exact", () => {
    const definition = attr("ideology", "exact");

    it("returns exact for identical strings", () => {
      expect(compareAttribute(definition, "Democratic", "Democratic")).toBe("exact");
    });

    it("returns miss for different strings, including case differences", () => {
      expect(compareAttribute(definition, "Fascist", "Democratic")).toBe("miss");
      expect(compareAttribute(definition, "democratic", "Democratic")).toBe("miss");
    });

    it("returns miss for non-string values", () => {
      expect(compareAttribute(definition, 1, 1)).toBe("miss");
    });
  });

  describe("boolean", () => {
    const definition = attr("accessToTheSea", "boolean");

    it.each([
      [true, true, "exact"],
      [false, false, "exact"],
      [true, false, "miss"],
      [false, true, "miss"],
    ] as const)("compares %s with %s as %s", (guess, target, expected) => {
      expect(compareAttribute(definition, guess, target)).toBe(expected);
    });

    it("does not coerce truthy values", () => {
      expect(compareAttribute(definition, "true", true)).toBe("miss");
      expect(compareAttribute(definition, 1, true)).toBe("miss");
    });
  });

  describe("number", () => {
    const definition = attr("stability", "number");

    it("returns exact for equal numbers, including zero", () => {
      expect(compareAttribute(definition, 56, 56)).toBe("exact");
      expect(compareAttribute(definition, 0, 0)).toBe("exact");
    });

    it("returns higher when the target is greater than the guess", () => {
      expect(compareAttribute(definition, 39, 84)).toBe("higher");
    });

    it("returns lower when the target is smaller than the guess", () => {
      expect(compareAttribute(definition, 84, 39)).toBe("lower");
    });

    it("handles off-by-one boundaries", () => {
      expect(compareAttribute(definition, 10, 11)).toBe("higher");
      expect(compareAttribute(definition, 11, 10)).toBe("lower");
    });

    it("returns miss for NaN, Infinity, and numeric strings", () => {
      expect(compareAttribute(definition, Number.NaN, 5)).toBe("miss");
      expect(compareAttribute(definition, 5, Number.POSITIVE_INFINITY)).toBe("miss");
      expect(compareAttribute(definition, "5", 5)).toBe("miss");
    });
  });

  describe("array", () => {
    const definition = attr("continents", "array");

    it("returns exact for the same items regardless of order", () => {
      expect(
        compareAttribute(definition, ["Oceania", "South America"], ["South America", "Oceania"]),
      ).toBe("exact");
    });

    it("ignores duplicate items", () => {
      expect(compareAttribute(definition, ["Asia", "Asia"], ["Asia"])).toBe("exact");
    });

    it("returns partial when only some items overlap", () => {
      expect(compareAttribute(definition, ["Allies", "Axis"], ["Allies"])).toBe("partial");
      expect(compareAttribute(definition, ["Europe"], ["Europe", "North America"])).toBe(
        "partial",
      );
    });

    it("returns miss when nothing overlaps", () => {
      expect(compareAttribute(definition, ["Asia"], ["Europe"])).toBe("miss");
    });

    it("treats two empty lists as exact and one empty list as miss", () => {
      expect(compareAttribute(definition, [], [])).toBe("exact");
      expect(compareAttribute(definition, [], ["Persian Empire"])).toBe("miss");
      expect(compareAttribute(definition, ["Persian Empire"], [])).toBe("miss");
    });

    it("returns miss for non-array values or arrays with non-strings", () => {
      expect(compareAttribute(definition, "Asia", ["Asia"])).toBe("miss");
      expect(compareAttribute(definition, ["Asia", 1], ["Asia"])).toBe("miss");
    });
  });

  it.each([["exact", "A"], ["array", ["A"]], ["number", 1], ["boolean", true]] as const)(
    "treats two missing %s values as equal and a one-sided gap as a miss",
    (type, value) => {
      const definition = attr("value", type);
      expect(compareAttribute(definition, undefined, undefined)).toBe("exact");
      expect(compareAttribute(definition, null, "—")).toBe("exact");
      expect(compareAttribute(definition, value, undefined)).toBe("miss");
      expect(compareAttribute(definition, undefined, value)).toBe("miss");
    },
  );
});

describe("evaluateGuess", () => {
  const definitions = [
    attr("ideology", "exact", 0),
    attr("continents", "array", 1),
    attr("stability", "number", 2),
    attr("accessToTheSea", "boolean", 3),
  ];

  const target = {
    slug: "australia",
    attributes: {
      ideology: "Democratic",
      continents: ["Oceania"],
      stability: 84,
      accessToTheSea: true,
    },
  };

  it("marks the guess as correct and every attribute exact for the target itself", () => {
    expect(evaluateGuess(definitions, target, target)).toEqual({
      correct: true,
      results: {
        ideology: "exact",
        continents: "exact",
        stability: "exact",
        accessToTheSea: "exact",
      },
    });
  });

  it("compares each defined attribute for a wrong guess", () => {
    const guess = {
      slug: "chile",
      attributes: {
        ideology: "Democratic",
        continents: ["South America", "Oceania"],
        stability: 21,
        accessToTheSea: true,
      },
    };

    expect(evaluateGuess(definitions, guess, target)).toEqual({
      correct: false,
      results: {
        ideology: "exact",
        continents: "partial",
        stability: "higher",
        accessToTheSea: "exact",
      },
    });
  });

  it("ignores attributes that are no longer defined", () => {
    const guess = { slug: "chile", attributes: { ...target.attributes, trainResearched: true } };
    const result = evaluateGuess(definitions.slice(0, 1), guess, {
      ...target,
      attributes: { ...target.attributes, trainResearched: false },
    });

    expect(Object.keys(result.results)).toEqual(["ideology"]);
  });

  it("never marks the right country wrong when its values are missing or malformed", () => {
    const broken = { slug: "x", attributes: { stability: "84" } };
    const result = evaluateGuess([attr("newAttribute", "exact"), attr("stability", "number")], broken, broken);

    expect(result).toEqual({ correct: true, results: { newAttribute: "exact", stability: "exact" } });
  });

  it("decides correctness by slug, not by attribute equality", () => {
    const twin = { ...target, slug: "australia-copy" };

    const result = evaluateGuess(definitions, twin, target);

    expect(result.correct).toBe(false);
    expect(Object.values(result.results).every((r) => r === "exact")).toBe(true);
  });

  it("returns an empty result set when no attributes are defined", () => {
    expect(evaluateGuess([], target, target)).toEqual({ correct: true, results: {} });
  });
});
