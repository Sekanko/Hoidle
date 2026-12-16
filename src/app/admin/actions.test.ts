// @vitest-environment node
import { readFileSync } from "node:fs";

import { updateTag } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { requireAdmin } from "@/server/auth/current-user";
import { EntityModel } from "@/server/db/models/entity.model";
import { createMongoGameConfigRepository } from "@/server/db/repositories/game-config.repository";
import { parseCountriesCsv } from "@/server/seed/countries-csv";
import { CATALOG_CACHE_TAGS } from "@/server/services/game-catalog.service";
import { createS3ObjectStorage } from "@/server/storage/s3-object-storage";
import type { AttributeDefinition } from "@/shared/game-config.schema";

import { changeColumn, createCountry, deleteCountry, saveCountry } from "./actions";

vi.mock("next/cache", () => ({ updateTag: vi.fn() }));
vi.mock("@/server/auth/current-user", () => ({ requireAdmin: vi.fn() }));
vi.mock("@/server/db/connection", () => ({ connectToDatabase: vi.fn() }));
vi.mock("@/server/db/models/entity.model", () => ({
  EntityModel: {
    updateOne: vi.fn(),
    find: vi.fn(),
    exists: vi.fn(),
    create: vi.fn(),
    findOneAndDelete: vi.fn(),
  },
}));
vi.mock("@/server/storage/s3-object-storage", () => ({ createS3ObjectStorage: vi.fn() }));
vi.mock("@/server/db/repositories/game-config.repository", () => ({
  createMongoGameConfigRepository: vi.fn(),
}));

const columns: AttributeDefinition[] = [
  { key: "side", label: "Side", type: "exact", options: ["A", "B"], order: 0 },
  { key: "groups", label: "Groups", type: "array", options: ["East", "West"], order: 1 },
  { key: "score", label: "Score", type: "number", order: 2 },
  { key: "coast", label: "Coast", type: "boolean", order: 3 },
];
const config = { getAttributes: vi.fn(), saveAttributes: vi.fn() };
const country = {
  slug: "old-name", name: " New name ", "value.side": "A", "value.groups": "West, East",
  "value.score": "0", "value.coast": "false",
};

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

function storedValues(rows: Record<string, unknown>[]) {
  vi.mocked(EntityModel.find).mockReturnValue({
    lean: async () => rows.map((attributes) => ({ attributes })),
  } as never);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(createMongoGameConfigRepository).mockReturnValue(config);
  config.getAttributes.mockResolvedValue(columns);
  vi.mocked(EntityModel.exists).mockReturnValue({ collation: async () => null } as never);
  vi.mocked(EntityModel.updateOne).mockResolvedValue({ matchedCount: 1 } as never);
  vi.mocked(EntityModel.exists).mockImplementation((() => {
    const query = Promise.resolve(null);
    return Object.assign(query, { collation: async () => null });
  }) as never);
  storedValues([]);
});

describe("admin actions", () => {
  it.each([
    { name: "saveCountry", action: saveCountry },
    { name: "createCountry", action: createCountry },
    { name: "deleteCountry", action: () => deleteCountry("chile") },
    { name: "changeColumn", action: changeColumn },
  ])("guards $name before catalog access", async ({ action }) => {
    vi.mocked(requireAdmin).mockRejectedValueOnce(new Error("NEXT_NOT_FOUND"));
    await expect(action(new FormData())).rejects.toThrow("NEXT_NOT_FOUND");
    expect(requireAdmin).toHaveBeenCalledOnce();
    expect(config.getAttributes).not.toHaveBeenCalled();
    expect(EntityModel.find).not.toHaveBeenCalled();
    expect(EntityModel.updateOne).not.toHaveBeenCalled();
    expect(EntityModel.create).not.toHaveBeenCalled();
    expect(EntityModel.findOneAndDelete).not.toHaveBeenCalled();
    expect(config.saveAttributes).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
  });
});

describe("saveCountry", () => {
  it("rejects an ambiguous name before modifying a country", async () => {
    vi.mocked(EntityModel.exists).mockImplementation((() => {
      const query = Promise.resolve(null);
      return Object.assign(query, { collation: async () => ({ _id: "other" }) });
    }) as never);
    expect(await saveCountry(form(country))).toMatchObject({ ok: false });
    expect(EntityModel.updateOne).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("sets only the name and typed active fields, preserving hidden data and identity", async () => {
    expect(await saveCountry(form(country))).toMatchObject({ ok: true });
    expect(EntityModel.updateOne).toHaveBeenCalledWith(
      { slug: "old-name" },
      { $set: {
        name: "New name", "attributes.side": "A", "attributes.groups": ["West", "East"],
        "attributes.score": 0, "attributes.coast": false,
      } },
      { runValidators: true },
    );
    expect(updateTag).toHaveBeenCalledWith(CATALOG_CACHE_TAGS.entities);
  });

  it("round-trips every seed row including empty arrays, false and multi-word options", async () => {
    const seed = parseCountriesCsv(readFileSync("data/countries.csv", "utf8"));
    config.getAttributes.mockResolvedValue(seed.attributes);
    for (const { slug, name, attributes } of seed.countries) {
      const data = form({ slug, name });
      const expected: Record<string, unknown> = { name };
      for (const [key, value] of Object.entries(attributes)) {
        data.set(`value.${key}`, Array.isArray(value) ? value.join(", ") : String(value));
        expected[`attributes.${key}`] = value;
      }
      expect(await saveCountry(data)).toMatchObject({ ok: true });
      expect(EntityModel.updateOne).toHaveBeenLastCalledWith(
        { slug }, { $set: expected }, { runValidators: true },
      );
    }
  });

  it.each([
    ["name", " "], ["slug", "not a slug"], ["value.groups", "East, North"],
    ["value.side", "C"], ["value.score", ""], ["value.score", "NaN"],
    ["value.score", "1e999"], ["value.coast", "1"], ["value.hidden", "changed"],
    ["isActive", "false"],
  ])("rejects %s = %s without writing", async (key, value) => {
    expect(await saveCountry(form({ ...country, [key]: value }))).toMatchObject({ ok: false });
    expect(EntityModel.updateOne).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("adds a country with valid defaults and skips a slug that is already used", async () => {
    vi.mocked(EntityModel.exists).mockImplementation(((filter: { slug?: string }) => {
      const query = Promise.resolve(filter.slug === "italy" ? { _id: "taken" } : null);
      return Object.assign(query, { collation: async () => null });
    }) as never);

    expect(await createCountry(form({ name: " Italy " }))).toMatchObject({ ok: true, slug: "italy-2" });
    expect(EntityModel.create).toHaveBeenCalledWith(expect.objectContaining({
      name: "Italy",
      slug: "italy-2",
      isActive: true,
      media: null,
      attributes: { side: "A", groups: [], score: 0, coast: false },
      publishedAt: expect.any(Date),
    }));
    expect(updateTag).toHaveBeenCalledWith(CATALOG_CACHE_TAGS.entities);
  });

  it("deletes the country and its border image", async () => {
    const storage = { deleteObject: vi.fn().mockResolvedValue(undefined) };
    vi.mocked(createS3ObjectStorage).mockReturnValue(storage as never);
    vi.mocked(EntityModel.findOneAndDelete).mockReturnValue({
      lean: async () => ({ media: { s3Key: "entities/italy.webp" } }),
    } as never);

    expect(await deleteCountry("italy")).toMatchObject({ ok: true });
    expect(storage.deleteObject).toHaveBeenCalledWith("entities/italy.webp");
    expect(updateTag).toHaveBeenCalledWith(CATALOG_CACHE_TAGS.entities);
  });

  it("does not insert a missing country or report success", async () => {
    vi.mocked(EntityModel.updateOne).mockResolvedValueOnce({ matchedCount: 0 } as never);
    expect(await saveCountry(form(country))).toMatchObject({ ok: false });
    expect(updateTag).not.toHaveBeenCalled();
  });
});

describe("changeColumn", () => {
  const add = { intent: "add", key: "focusTree", label: " Tree ", type: "array", options: "One, Two" };

  it("appends a definition and expires the classic headers", async () => {
    expect(await changeColumn(form(add))).toMatchObject({ ok: true });
    expect(config.saveAttributes).toHaveBeenCalledWith([
      ...columns, { key: "focusTree", label: "Tree", type: "array", options: ["One", "Two"], order: 4 },
    ]);
    expect(updateTag).toHaveBeenCalledWith(CATALOG_CACHE_TAGS.gameConfig);
  });

  it("changes just a label and options", async () => {
    const edit = { intent: "edit", key: "side", label: "Alignment", options: "A, B, C" };
    expect(await changeColumn(form(edit))).toMatchObject({ ok: true });
    expect(config.saveAttributes).toHaveBeenCalledWith([
      { ...columns[0], label: "Alignment", options: ["A", "B", "C"] }, ...columns.slice(1),
    ]);
  });

  it.each([
    ["up", "groups", [1, 0, 2, 3]],
    ["down", "score", [0, 1, 3, 2]],
    ["hide", "side", [1, 2, 3]],
  ] as const)("applies %s and compacts order without touching countries", async (intent, key, order) => {
    expect(await changeColumn(form({ intent, key }))).toMatchObject({ ok: true });
    expect(config.saveAttributes).toHaveBeenCalledWith(
      order.map((index, order) => ({ ...columns[index], order })),
    );
    expect(EntityModel.updateOne).not.toHaveBeenCalled();
  });

  it.each<Record<string, string>>([
    { ...add, key: "side" }, { ...add, key: "a.b" }, { ...add, key: "constructor" },
    { ...add, key: "prototype" }, { ...add, options: "One, One" },
    { ...add, label: " " }, { ...add, type: "date" }, { ...add, type: "number" },
    { ...add, intent: "edit", key: "side" }, { intent: "hide", key: "unknown" },
    { intent: "up", key: "side" }, { intent: "down", key: "coast" },
  ])("rejects invalid column changes: %o", async (fields) => {
    expect(await changeColumn(form(fields))).toMatchObject({ ok: false });
    expect(config.saveAttributes).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("prevents reusing a hidden key with an incompatible type", async () => {
    storedValues([{ focusTree: false }]);
    expect(await changeColumn(form(add))).toMatchObject({ ok: false });
    expect(config.saveAttributes).not.toHaveBeenCalled();
  });

  it("restores a matching hidden definition without rewriting stored values", async () => {
    storedValues([{ focusTree: ["One"] }, { focusTree: [] }]);
    expect(await changeColumn(form(add))).toMatchObject({ ok: true });
    expect(config.saveAttributes).toHaveBeenCalledOnce();
    expect(EntityModel.updateOne).not.toHaveBeenCalled();
  });

  it("does not silently invalidate an option used by a country", async () => {
    storedValues([{ side: "A" }]);
    const edit = { intent: "edit", key: "side", label: "Side", options: "B, C" };
    expect(await changeColumn(form(edit))).toMatchObject({ ok: false });
    expect(config.saveAttributes).not.toHaveBeenCalled();
  });
});
