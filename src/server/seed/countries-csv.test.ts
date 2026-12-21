// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { CsvParseError, parseCountriesCsv } from "./countries-csv";

const HEADER =
  "Name;Continents;Ideology;Historical faction;Stability;National focus tree;Access to the sea;Train researched;Formable nations;Civilian Factories;url";

const ROWS = {
  afghanistan:
    "Kingdom of Afghanistan;Asia;Non-Aligned;None;56;true;false;false;Persian Empire;2;Afganistan.png",
  chile: "Chile;South America, Oceania;Democratic;Allies;21;true;true;true;None;8;Czile.png",
  bulgaria: "Bulgaria;Europe;Non-Aligned;Allies, Axis;38;true;true;true;None;11;Bułgaria.png",
};

const csv = (...rows: string[]) => [HEADER, ...rows].join("\r\n");

function parseError(text: string): CsvParseError {
  try {
    parseCountriesCsv(text);
  } catch (error) {
    if (error instanceof CsvParseError) return error;
    throw error;
  }
  throw new Error("Expected CsvParseError");
}

describe("parseCountriesCsv", () => {
  it("maps a row to a slug, typed attributes and sorted lists", () => {
    const { countries } = parseCountriesCsv(csv(ROWS.chile));

    expect(countries).toEqual([
      {
        name: "Chile",
        slug: "chile",
        attributes: {
          continents: ["Oceania", "South America"],
          ideology: "Democratic",
          historicalFactions: ["Allies"],
          stability: 21,
          nationalFocusTree: true,
          accessToTheSea: true,
          trainResearched: true,
          formableNations: [],
          civilianFactories: 8,
        },
        imageFile: "Czile.png",
      },
    ]);
  });

  it("treats the image column as optional", () => {
    const withoutImageColumn = [HEADER.replace(";url", ""), ROWS.chile.replace(";Czile.png", "")];

    const [chile] = parseCountriesCsv(withoutImageColumn.join("\n")).countries;

    expect(chile).not.toHaveProperty("imageFile");
  });

  it("accepts image names with spaces and diacritics", () => {
    const row = ROWS.chile.replace("Czile.png", "Numero uno Bułgaria.png");

    expect(parseCountriesCsv(csv(row)).countries[0].imageFile).toBe("Numero uno Bułgaria.png");
  });

  it.each(["../secret.png", "dir/Czile.png", "dir\\Czile.png", "Czile.gif", "Czile"])(
    "rejects image name %j",
    (fileName) => {
      const error = parseError(csv(ROWS.chile.replace("Czile.png", fileName)));

      expect(error.message).toBe(`Line 2: url must be an image file name, got "${fileName}"`);
    },
  );

  it('stores "None" lists as empty arrays', () => {
    const [afghanistan] = parseCountriesCsv(csv(ROWS.afghanistan)).countries;

    expect(afghanistan.attributes.historicalFactions).toEqual([]);
    expect(afghanistan.attributes.formableNations).toEqual(["Persian Empire"]);
  });

  it("defines attributes in legacy column order with options for enumerable columns", () => {
    const { attributes } = parseCountriesCsv(csv(ROWS.afghanistan, ROWS.chile, ROWS.bulgaria));

    expect(attributes.map(({ key, type, order }) => [key, type, order])).toEqual([
      ["continents", "array", 0],
      ["ideology", "exact", 1],
      ["historicalFactions", "array", 2],
      ["stability", "number", 3],
      ["nationalFocusTree", "boolean", 4],
      ["accessToTheSea", "boolean", 5],
      ["trainResearched", "boolean", 6],
      ["formableNations", "array", 7],
      ["civilianFactories", "number", 8],
    ]);
    expect(attributes.find((a) => a.key === "continents")?.options).toEqual([
      "Asia",
      "Europe",
      "Oceania",
      "South America",
    ]);
    expect(attributes.find((a) => a.key === "ideology")?.options).toEqual([
      "Democratic",
      "Non-Aligned",
    ]);
    expect(attributes.find((a) => a.key === "historicalFactions")?.options).toEqual([
      "Allies",
      "Axis",
    ]);
    expect(attributes.find((a) => a.key === "formableNations")).not.toHaveProperty("options");
    expect(attributes.find((a) => a.key === "stability")).not.toHaveProperty("options");
  });

  it("handles a BOM, LF line endings, blank lines and padded cells", () => {
    const text = `\uFEFF${HEADER}\n\n  ${ROWS.chile.replaceAll(";", " ; ")}  \n\n`;

    expect(parseCountriesCsv(text).countries.map((c) => c.slug)).toEqual(["chile"]);
  });

  it("accepts columns in any order and ignores extra columns", () => {
    const header = HEADER.split(";").reverse().join(";");
    const row = ROWS.chile.split(";").reverse().join(";");

    expect(parseCountriesCsv(`${header}\n${row}`).countries[0].attributes.stability).toBe(21);
  });

  it("deduplicates repeated list items", () => {
    const row = ROWS.chile.replace("South America, Oceania", "Oceania, Oceania");

    expect(parseCountriesCsv(csv(row)).countries[0].attributes.continents).toEqual(["Oceania"]);
  });

  describe("errors", () => {
    it("rejects an empty file", () => {
      expect(parseError("").message).toBe("CSV is empty");
    });

    it("rejects a header without data rows", () => {
      expect(parseError(HEADER).message).toBe("CSV has no country rows");
    });

    it("lists missing columns", () => {
      const header = HEADER.replace(";Stability", "").replace(";Ideology", "");

      expect(parseError(`${header}\n`).message).toBe("Line 1: missing columns: Ideology, Stability");
    });

    it("reports the line of a row with a wrong column count", () => {
      const error = parseError(csv(ROWS.chile, "Broken;Asia"));

      expect(error.line).toBe(3);
      expect(error.message).toMatch(/expected 11 columns, got 2/);
    });

    it.each([
      ["a negative number", ROWS.chile.replace(";21;", ";-21;"), /Stability must be a non-negative integer/],
      ["a decimal number", ROWS.chile.replace(";21;", ";2.5;"), /Stability must be a non-negative integer/],
      ["a non-boolean flag", ROWS.chile.replace(";true;true;true;", ";yes;true;true;"), /National focus tree must be true or false/],
      ["a capitalised boolean", ROWS.chile.replace(";true;true;true;", ";True;true;true;"), /must be true or false/],
      ["an empty ideology", ROWS.chile.replace(";Democratic;", ";;"), /Ideology must be a non-empty value/],
      ["an empty list", ROWS.chile.replace(";Allies;", ";;"), /Historical faction must be a list or "None"/],
      ["None mixed with values", ROWS.chile.replace(";Allies;", ";Allies, None;"), /either "None" or a list without it/],
      ["an empty name", ROWS.chile.replace("Chile;", ";"), /name is empty/],
      ["a name without letters or digits", ROWS.chile.replace("Chile;", "???;"), /cannot build a slug/],
    ])("rejects %s with its line number", (_case, row, message) => {
      const error = parseError(csv(ROWS.afghanistan, row));

      expect(error.line).toBe(3);
      expect(error.message).toMatch(message);
    });

    it("rejects names that produce the same slug", () => {
      const error = parseError(csv(ROWS.chile, ROWS.chile.replace("Chile;", "CHILE;")));

      expect(error.message).toBe('Line 3: duplicate country slug "chile"');
    });
  });

  it("parses the bundled countries.csv", () => {
    const text = readFileSync(path.join(process.cwd(), "data", "countries.csv"), "utf8");

    const { attributes, countries } = parseCountriesCsv(text);

    expect(attributes).toHaveLength(9);
    expect(countries).toHaveLength(91);
    expect(new Set(countries.map((c) => c.slug)).size).toBe(91);
    expect(countries.find((c) => c.slug === "bulgaria")?.attributes.historicalFactions).toEqual([
      "Allies",
      "Axis",
    ]);
  });
});
