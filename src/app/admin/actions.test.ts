// @vitest-environment node
import { readFileSync } from "node:fs";

import { updateTag } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { requireAdmin } from "@/server/auth/current-user";
import { EntityModel } from "@/server/db/models/entity.model";
import {
  bumpCatalogRevision,
  getCatalogState,
  setMaintenance,
  setModeEnabled,
} from "@/server/db/repositories/catalog-state.repository";
import { invalidateActiveEntitiesCache } from "@/server/db/repositories/entity.repository";
import { createMongoGameConfigRepository } from "@/server/db/repositories/game-config.repository";
import { parseCountriesCsv } from "@/server/seed/countries-csv";
import { CATALOG_CACHE_TAGS } from "@/server/services/game-catalog.service";
import { createS3ObjectStorage } from "@/server/storage/s3-object-storage";
import type { AttributeDefinition } from "@/shared/game-config.schema";

import {
  changeColumn,
  changeMaintenance,
  changeModeAvailability,
  createCountry,
  deleteCountry,
  saveColumnValues,
  saveCountry,
} from "./actions";

vi.mock("next/cache", () => ({ updateTag: vi.fn() }));
vi.mock("@/server/auth/current-user", () => ({ requireAdmin: vi.fn() }));
vi.mock("@/server/db/connection", () => ({ connectToDatabase: vi.fn() }));
vi.mock("@/server/db/models/entity.model", () => ({
  EntityModel: {
    updateOne: vi.fn(),
    updateMany: vi.fn(),
    bulkWrite: vi.fn(),
    find: vi.fn(),
    exists: vi.fn(),
    create: vi.fn(),
    findOneAndDelete: vi.fn(),
  },
}));
vi.mock("@/server/db/repositories/catalog-state.repository", () => ({
  bumpCatalogRevision: vi.fn(), getCatalogState: vi.fn(), setMaintenance: vi.fn(), setModeEnabled: vi.fn(),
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
  invalidateActiveEntitiesCache();
  vi.mocked(getCatalogState).mockResolvedValue({ maintenance: true, revision: 0, disabledModes: [] });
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
    { name: "saveColumnValues", action: saveColumnValues },
    { name: "changeMaintenance", action: () => changeMaintenance(true) },
    { name: "changeModeAvailability", action: () => changeModeAvailability("borders", false) },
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
    expect(setMaintenance).not.toHaveBeenCalled();
    expect(setModeEnabled).not.toHaveBeenCalled();
  });

  it.each([
    { name: "saveCountry", action: () => saveCountry(form(country)) },
    { name: "createCountry", action: () => createCountry(form({ name: "Italy" })) },
    { name: "deleteCountry", action: () => deleteCountry("chile") },
    { name: "changeColumn", action: () => changeColumn(form({ intent: "delete", key: "side" })) },
    { name: "saveColumnValues", action: () => saveColumnValues(form({ key: "score", "value.chile": "1" })) },
  ])("refuses $name while the game is live", async ({ action }) => {
    vi.mocked(getCatalogState).mockResolvedValue({ maintenance: false, revision: 0, disabledModes: [] });
    expect(await action()).toMatchObject({ ok: false, message: expect.stringMatching(/maintenance/i) });
    expect(EntityModel.updateOne).not.toHaveBeenCalled();
    expect(EntityModel.create).not.toHaveBeenCalled();
    expect(EntityModel.findOneAndDelete).not.toHaveBeenCalled();
    expect(EntityModel.bulkWrite).not.toHaveBeenCalled();
    expect(config.saveAttributes).not.toHaveBeenCalled();
    expect(bumpCatalogRevision).not.toHaveBeenCalled();
  });
});

describe("deleteCountry", () => {
  it("never passes a query operator to MongoDB", async () => {
    expect(await deleteCountry({ $ne: "" } as never)).toMatchObject({ ok: false });
    expect(EntityModel.findOneAndDelete).not.toHaveBeenCalled();
  });
});

describe("changeModeAvailability", () => {
  it("switches a known mode while the game is live and rejects anything else", async () => {
    vi.mocked(getCatalogState).mockResolvedValue({ maintenance: false, revision: 0, disabledModes: [] });
    expect(await changeModeAvailability("borders", false)).toMatchObject({ ok: true });
    expect(setModeEnabled).toHaveBeenCalledExactlyOnceWith("borders", false);
    expect(await changeModeAvailability("quiz" as never, true)).toMatchObject({ ok: false });
    expect(setModeEnabled).toHaveBeenCalledOnce();
  });
});

describe("changeMaintenance", () => {
  const complete = { side: "A", groups: [], score: 0, coast: false };

  function activeCountries(rows: { name: string; attributes: Record<string, unknown> }[]) {
    vi.mocked(EntityModel.find).mockReturnValue({ lean: async () => rows } as never);
  }

  it("starts at once and ends when every country is complete", async () => {
    expect(await changeMaintenance(true)).toMatchObject({ ok: true });
    expect(setMaintenance).toHaveBeenLastCalledWith(true);
    activeCountries([{ name: "Chile", attributes: complete }]);
    expect(await changeMaintenance(false)).toMatchObject({ ok: true });
    expect(setMaintenance).toHaveBeenLastCalledWith(false);
  });

  it("stays on and names the gaps while values are missing", async () => {
    activeCountries([
      { name: "Chile", attributes: complete },
      { name: "Italy", attributes: { ...complete, side: "—", score: undefined } },
    ]);
    expect(await changeMaintenance(false)).toEqual({
      ok: false, message: "Fill in the missing values first: Italy (Side, Score).",
    });
    expect(setMaintenance).not.toHaveBeenCalled();
  });
});

describe("saveColumnValues", () => {
  it("writes typed values for every country", async () => {
    expect(await saveColumnValues(form({ key: "score", "value.chile": "5", "value.peru": "0" })))
      .toMatchObject({ ok: true });
    expect(EntityModel.bulkWrite).toHaveBeenCalledWith([
      { updateOne: { filter: { slug: "chile" }, update: { $set: { "attributes.score": 5 } } } },
      { updateOne: { filter: { slug: "peru" }, update: { $set: { "attributes.score": 0 } } } },
    ]);
    expect(bumpCatalogRevision).toHaveBeenCalledOnce();
  });

  it.each<Record<string, string>>([
    { key: "unknown", "value.chile": "1" }, { key: "score" },
    { key: "score", "value.chile": "" }, { key: "score", "value.$where": "1" },
    { key: "side", "value.chile": "—" },
  ])("rejects %o without writing", async (input) => {
    expect(await saveColumnValues(form(input))).toMatchObject({ ok: false });
    expect(EntityModel.bulkWrite).not.toHaveBeenCalled();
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

  it("saves the other fields when one is still unset", async () => {
    const { "value.score": score, ...rest } = country;
    expect(score).toBeDefined();
    expect(await saveCountry(form({ ...rest, "unset.score": "1" }))).toMatchObject({ ok: true });
    expect(vi.mocked(EntityModel.updateOne).mock.calls[0][1]).toEqual({ $set: {
      name: "New name", "attributes.side": "A", "attributes.groups": ["West", "East"], "attributes.coast": false,
    } });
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

  it("adds a country without made-up values and skips a slug that is already used", async () => {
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
      attributes: {},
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
  const add = { intent: "add", key: "focusTree", label: " Tree ", type: "array", options: "One, Two", fill: "One" };

  it("gives every country without a value the starting value", async () => {
    storedValues([{ focusTree: "—" }]);
    expect(await changeColumn(form(add))).toMatchObject({ ok: true });
    expect(EntityModel.updateMany).toHaveBeenCalledWith(
      { "attributes.focusTree": { $in: [null, "-", "–", "—"] } },
      { $set: { "attributes.focusTree": ["One"] } },
    );
  });

  it("can add a column without a starting value", async () => {
    const { fill, ...withoutFill } = add;
    expect(fill).toBeDefined();
    expect(await changeColumn(form(withoutFill))).toMatchObject({ ok: true });
    expect(config.saveAttributes).toHaveBeenCalledOnce();
    expect(EntityModel.updateMany).not.toHaveBeenCalled();
  });

  it("sets a starting value while editing, checked against the new options", async () => {
    const edit = { intent: "edit", key: "side", label: "Side", options: "A, B, C" };
    expect(await changeColumn(form({ ...edit, fill: "D" }))).toMatchObject({ ok: false });
    expect(EntityModel.updateMany).not.toHaveBeenCalled();
    expect(await changeColumn(form({ ...edit, fill: "C" }))).toMatchObject({ ok: true });
    expect(EntityModel.updateMany).toHaveBeenCalledWith(
      { "attributes.side": { $in: [null, "-", "–", "—"] } }, { $set: { "attributes.side": "C" } },
    );
  });

  it("deletes a column together with its values in every country", async () => {
    expect(await changeColumn(form({ intent: "delete", key: "side" }))).toMatchObject({ ok: true });
    expect(EntityModel.updateMany).toHaveBeenCalledWith(
      { "attributes.side": { $exists: true } }, { $unset: { "attributes.side": "" } },
    );
    expect(config.saveAttributes).toHaveBeenCalledWith(
      columns.slice(1).map((column, order) => ({ ...column, order })),
    );
    expect(bumpCatalogRevision).toHaveBeenCalledOnce();
  });

  it("keeps the column listed when removing its values fails", async () => {
    vi.mocked(EntityModel.updateMany).mockRejectedValueOnce(new Error("db down"));
    await expect(changeColumn(form({ intent: "delete", key: "side" }))).rejects.toThrow("db down");
    expect(config.saveAttributes).not.toHaveBeenCalled();
  });

  it("sets a starting value on an existing column later", async () => {
    expect(await changeColumn(form({ intent: "fill", key: "score", fill: "0" }))).toMatchObject({ ok: true });
    expect(EntityModel.updateMany).toHaveBeenCalledWith(
      { "attributes.score": { $in: [null, "-", "–", "—"] } }, { $set: { "attributes.score": 0 } },
    );
    expect(config.saveAttributes).toHaveBeenCalledWith(columns);
  });

  it.each<Record<string, string>>([
    { intent: "fill", key: "score", fill: "" }, { intent: "fill", key: "side", fill: "C" },
    { intent: "fill", key: "unknown", fill: "1" }, { intent: "fill", key: "score" },
  ])("rejects %o without writing", async (input) => {
    expect(await changeColumn(form(input))).toMatchObject({ ok: false });
    expect(EntityModel.updateMany).not.toHaveBeenCalled();
    expect(config.saveAttributes).not.toHaveBeenCalled();
  });

  it.each(["Three", "—"])("rejects the starting value %s before writing", async (fill) => {
    expect(await changeColumn(form({ ...add, fill }))).toMatchObject({ ok: false });
    expect(EntityModel.updateMany).not.toHaveBeenCalled();
    expect(config.saveAttributes).not.toHaveBeenCalled();
  });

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
    { ...add, intent: "edit", key: "side" }, { intent: "delete", key: "unknown" },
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
