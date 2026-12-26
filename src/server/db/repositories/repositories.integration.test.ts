// @vitest-environment node
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AttributeDefinition } from "@/shared/game-config.schema";

import { connectToDatabase, disconnectFromDatabase } from "../connection";
import { EntityModel } from "../models/entity.model";
import { GameConfigModel } from "../models/game-config.model";
import {
  countryNameTaken,
  fillMissingValues,
  getStoredValues,
  insertCountry,
  listCountries,
  removeColumnValues,
  removeCountry,
  setColumnValues,
  updateCountry,
} from "./admin.repository";
import { bumpCatalogRevision, getCatalogState, setMaintenance, setModeEnabled } from "./catalog-state.repository";
import { createMongoEntityRepository, type EntityUpsert } from "./entity.repository";
import { createMongoGameConfigRepository } from "./game-config.repository";

const testUri = process.env.MONGODB_TEST_URI;

describe.skipIf(!testUri)("Mongo repositories (integration)", () => {
  const gameConfig = createMongoGameConfigRepository();
  const entities = createMongoEntityRepository();

  beforeAll(async () => {
    const uri = new URL(testUri!);
    uri.pathname = `/hoi4dle-test-${process.pid}`;
    process.env.MONGODB_URI = uri.toString();
    await connectToDatabase();
    await EntityModel.syncIndexes();
  });

  beforeEach(async () => {
    await Promise.all([EntityModel.deleteMany({}), GameConfigModel.deleteMany({})]);
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await disconnectFromDatabase();
  });

  describe("GameConfigRepository", () => {
    const definitions: AttributeDefinition[] = [
      { key: "stability", label: "Stability", type: "number", order: 1 },
      { key: "ideology", label: "Ideology", type: "exact", order: 0, options: ["Democratic"] },
    ];

    it("returns no attributes before the config is saved", async () => {
      await expect(gameConfig.getAttributes()).resolves.toEqual([]);
    });

    it("round-trips attributes sorted by order", async () => {
      await gameConfig.saveAttributes(definitions);

      await expect(gameConfig.getAttributes()).resolves.toEqual([definitions[1], definitions[0]]);
    });

    it("replaces attributes on save so removed definitions disappear", async () => {
      await gameConfig.saveAttributes(definitions);
      await gameConfig.saveAttributes([definitions[0]]);

      await expect(gameConfig.getAttributes()).resolves.toEqual([definitions[0]]);
      await expect(GameConfigModel.countDocuments()).resolves.toBe(1);
    });

    it("keeps maintenance and revision apart from the columns", async () => {
      expect(await getCatalogState()).toEqual({ maintenance: false, revision: 0, disabledModes: [] });
      await setMaintenance(true);
      await bumpCatalogRevision();
      await gameConfig.saveAttributes(definitions);
      expect(await getCatalogState()).toEqual({ maintenance: true, revision: 1, disabledModes: [] });
      await setMaintenance(false);
      expect(await getCatalogState()).toEqual({ maintenance: false, revision: 1, disabledModes: [] });
      expect(await gameConfig.getAttributes()).toHaveLength(2);
    });

    it("turns single modes off and on again", async () => {
      await setModeEnabled("borders", false);
      await setModeEnabled("borders", false);
      expect((await getCatalogState()).disabledModes).toEqual(["borders"]);
      await setModeEnabled("borders", true);
      expect((await getCatalogState()).disabledModes).toEqual([]);
    });

    it("rejects invalid definitions without writing", async () => {
      const invalid = [{ ...definitions[0], key: "has space" }];

      await expect(gameConfig.saveAttributes(invalid)).rejects.toThrow();
      await expect(GameConfigModel.countDocuments()).resolves.toBe(0);
    });
  });

  describe("EntityRepository", () => {
    const published = new Date("2025-01-01T00:00:00Z");
    const row = (slug: string, overrides: Partial<EntityUpsert> = {}): EntityUpsert => ({
      name: slug.toUpperCase(),
      slug,
      attributes: { stability: 50 },
      createdAt: published,
      publishedAt: published,
      ...overrides,
    });

    it("inserts new entities as active with no media", async () => {
      await expect(entities.upsertBySlug([row("chile"), row("peru")])).resolves.toEqual({
        inserted: 2,
        updated: 0,
      });

      await expect(entities.findBySlug("chile")).resolves.toEqual({
        name: "CHILE",
        slug: "chile",
        attributes: { stability: 50 },
        media: null,
        isActive: true,
        createdAt: published,
        publishedAt: published,
      });
    });

    it("updates name and attributes on re-run but keeps original dates", async () => {
      await entities.upsertBySlug([row("chile")]);

      const later = new Date("2026-06-01T00:00:00Z");
      const summary = await entities.upsertBySlug([
        row("chile", { name: "Chile", attributes: { stability: 21 }, createdAt: later, publishedAt: later }),
      ]);

      expect(summary).toEqual({ inserted: 0, updated: 1 });
      await expect(entities.findBySlug("chile")).resolves.toMatchObject({
        name: "Chile",
        attributes: { stability: 21 },
        createdAt: published,
        publishedAt: published,
      });
    });

    it("keeps empty attribute objects instead of dropping them", async () => {
      await entities.upsertBySlug([row("empty", { attributes: {} })]);

      await expect(entities.findBySlug("empty")).resolves.toMatchObject({ attributes: {} });
    });

    it("preserves hidden fields and publication dates when an admin edits visible values", async () => {
      await entities.upsertBySlug([row("chile", { attributes: { hidden: ["South"], score: 5 } })]);
      expect(await updateCountry("chile", "Chile", { score: 0, coast: false })).toBe(true);
      expect(await listCountries()).toMatchObject([{ slug: "chile", name: "Chile" }]);
      expect(await countryNameTaken("chile", "Chile")).toBe(false);
      expect(await countryNameTaken("peru", "CHILE")).toBe(true);
      expect(await getStoredValues("hidden")).toEqual([["South"]]);
      expect(await entities.findBySlug("chile")).toMatchObject({
        attributes: { hidden: ["South"], score: 0, coast: false },
        publishedAt: published,
        createdAt: published,
      });
      expect(await updateCountry("missing", "Missing", {})).toBe(false);
    });

    it("fills only missing values of a column and then sets them per country", async () => {
      await entities.upsertBySlug([
        row("chile", { attributes: { tree: "Own" } }),
        row("peru", { attributes: { tree: "—" } }),
        row("cuba", { attributes: {} }),
      ]);
      await fillMissingValues("tree", "Generic");
      const values = async () => (await listCountries()).map(({ slug, attributes }) => [slug, attributes.tree]);
      expect(await values()).toEqual([["chile", "Own"], ["cuba", "Generic"], ["peru", "Generic"]]);
      await setColumnValues("tree", new Map([["peru", "Inca"], ["missing", "x"]]));
      expect(await values()).toEqual([["chile", "Own"], ["cuba", "Generic"], ["peru", "Inca"]]);
    });

    it("removes one column's values and leaves the others", async () => {
      await entities.upsertBySlug([row("chile", { attributes: { tree: "Own", score: 1 } }), row("peru")]);
      await removeColumnValues("tree");
      expect(await getStoredValues("tree")).toEqual([]);
      expect(await entities.findBySlug("chile")).toMatchObject({ attributes: { score: 1 } });
    });

    it("adds a country and deletes it together with its border image key", async () => {
      await insertCountry({ name: "Atlantis", slug: "atlantis", attributes: { score: 1 }, publishedAt: published });
      const media = { s3Key: "entities/atlantis.webp", cropFocus: { x: 0.5, y: 0.5, rotation: 0 } };
      await entities.setMedia("atlantis", media);

      expect(await listCountries()).toContainEqual({ name: "Atlantis", slug: "atlantis", attributes: { score: 1 } });
      expect(await removeCountry("atlantis")).toEqual({ mediaKey: media.s3Key });
      expect(await entities.findBySlug("atlantis")).toBeNull();
      expect(await removeCountry("atlantis")).toBeNull();
    });

    it("returns only active entities from findActive", async () => {
      await entities.upsertBySlug([row("chile"), row("peru")]);
      await EntityModel.updateOne({ slug: "peru" }, { isActive: false });

      const active = await entities.findActive();

      expect(active.map((entity) => entity.slug)).toEqual(["chile"]);
    });

    it("returns null for an unknown slug", async () => {
      await expect(entities.findBySlug("atlantis")).resolves.toBeNull();
    });

    it("does nothing for an empty batch", async () => {
      await expect(entities.upsertBySlug([])).resolves.toEqual({ inserted: 0, updated: 0 });
    });

    it("sets media and keeps it when the seed re-runs", async () => {
      const media = { s3Key: "entities/abc.webp", cropFocus: { x: 0.25, y: 0.75, rotation: 0 } };
      await entities.upsertBySlug([row("chile")]);

      await expect(entities.setMedia("chile", media)).resolves.toBe(true);
      await entities.upsertBySlug([row("chile", { name: "Chile" })]);

      await expect(entities.findBySlug("chile")).resolves.toMatchObject({ name: "Chile", media });
    });

    it("reports a missing entity when setting media", async () => {
      const media = { s3Key: "entities/abc.webp", cropFocus: { x: 0.5, y: 0.5, rotation: 0 } };

      await expect(entities.setMedia("atlantis", media)).resolves.toBe(false);
    });

    it("rejects a crop focus outside the image", async () => {
      await entities.upsertBySlug([row("chile")]);

      await expect(
        entities.setMedia("chile", { s3Key: "entities/abc.webp", cropFocus: { x: 1.5, y: 0.5, rotation: 0 } }),
      ).rejects.toThrow();
      await expect(entities.findBySlug("chile")).resolves.toMatchObject({ media: null });
    });
  });
});
