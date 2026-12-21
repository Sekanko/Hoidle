import { describe, expect, it } from "vitest";

import type { GuessOption } from "@/shared/guess.schema";

import { filterSuggestions } from "./guess-suggestions";

const OPTIONS: GuessOption[] = [
  { slug: "german-reich", name: "German Reich" },
  { slug: "poland", name: "Poland" },
  { slug: "united-kingdom", name: "United Kingdom" },
  { slug: "united-states", name: "United States" },
  { slug: "sao-paulo", name: "São Paulo" },
];

const NONE = new Set<string>();

function names(query: string, excluded: ReadonlySet<string> = NONE) {
  return filterSuggestions(query, OPTIONS, excluded).map((option) => option.name);
}

describe("filterSuggestions", () => {
  it("returns nothing for an empty or blank query", () => {
    expect(names("")).toEqual([]);
    expect(names("   ")).toEqual([]);
  });

  it("matches the start of the name case-insensitively", () => {
    expect(names("pol")).toEqual(["Poland"]);
    expect(names("UNITED")).toEqual(["United Kingdom", "United States"]);
  });

  it("matches the start of any later word", () => {
    expect(names("reich")).toEqual(["German Reich"]);
    expect(names("king")).toEqual(["United Kingdom"]);
  });

  it("ignores spaces in both the query and the name", () => {
    expect(names("unitedk")).toEqual(["United Kingdom"]);
    expect(names("united s")).toEqual(["United States"]);
  });

  it("does not match from the middle of a word", () => {
    expect(names("land")).toEqual([]);
    expect(names("eich")).toEqual([]);
  });

  it("ignores diacritics", () => {
    expect(names("sao")).toEqual(["São Paulo"]);
    expect(names("São")).toEqual(["São Paulo"]);
  });

  it("drops options that were already guessed", () => {
    expect(names("united", new Set(["united-kingdom"]))).toEqual(["United States"]);
  });

  it("keeps the order of the provided options", () => {
    const reversed = [...OPTIONS].reverse();
    expect(filterSuggestions("united", reversed, NONE).map((o) => o.slug)).toEqual([
      "united-states",
      "united-kingdom",
    ]);
  });
});
