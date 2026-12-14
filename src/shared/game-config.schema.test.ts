import { describe, expect, it } from "vitest";

import { attributeDefinitionSchema } from "./game-config.schema";

const valid = {
  key: "historicalFactions",
  label: "Historical factions",
  type: "array",
  options: ["Allies", "Axis", "Comintern"],
  order: 2,
};

describe("attributeDefinitionSchema", () => {
  it("accepts a valid definition", () => {
    expect(attributeDefinitionSchema.parse(valid)).toEqual(valid);
  });

  it("makes options optional", () => {
    expect(attributeDefinitionSchema.safeParse({ ...valid, options: undefined }).success).toBe(
      true,
    );
  });

  it("trims the label", () => {
    expect(attributeDefinitionSchema.parse({ ...valid, label: "  Stability " }).label).toBe(
      "Stability",
    );
  });

  it.each(["", "1stability", "has space", "with-dash", "dotted.key"])(
    "rejects key %j",
    (key) => {
      expect(attributeDefinitionSchema.safeParse({ ...valid, key }).success).toBe(false);
    },
  );

  it.each([
    ["unknown type", { type: "text" }],
    ["blank label", { label: "   " }],
    ["negative order", { order: -1 }],
    ["fractional order", { order: 1.5 }],
    ["blank option", { options: ["Allies", " "] }],
  ])("rejects %s", (_name, override) => {
    expect(attributeDefinitionSchema.safeParse({ ...valid, ...override }).success).toBe(false);
  });
});
