"use server";

import "server-only";

import { updateTag } from "next/cache";

import { requireAdmin } from "@/server/auth/current-user";
import {
  countryNameTaken,
  fillMissingValues,
  insertCountry,
  removeColumnValues,
  removeCountry,
  setColumnValues,
  slugTaken,
  updateCountry,
} from "@/server/db/repositories/admin.repository";
import {
  bumpCatalogRevision,
  getCatalogState,
  setMaintenance,
  setModeEnabled,
} from "@/server/db/repositories/catalog-state.repository";
import { createMongoEntityRepository } from "@/server/db/repositories/entity.repository";
import { createMongoGameConfigRepository } from "@/server/db/repositories/game-config.repository";
import {
  chooseSlug,
  describeMissingValues,
  MAINTENANCE_REQUIRED,
  parseColumnValues,
  parseCountry,
  prepareColumns,
} from "@/server/services/admin-catalog.service";
import { CATALOG_CACHE_TAGS } from "@/server/services/game-catalog.service";
import { createS3ObjectStorage } from "@/server/storage/s3-object-storage";
import { countrySchema } from "@/shared/admin.schema";
import { GAME_MODES, type GameMode } from "@/shared/game-modes";

type CacheTag = (typeof CATALOG_CACHE_TAGS)[keyof typeof CATALOG_CACHE_TAGS];

async function catalogChanged(...tags: CacheTag[]) {
  tags.forEach((tag) => updateTag(tag));
  await bumpCatalogRevision();
}

export async function changeMaintenance(active: boolean) {
  await requireAdmin();
  if (active !== true) {
    const [columns, countries] = await Promise.all([
      createMongoGameConfigRepository().getAttributes(), createMongoEntityRepository().findActive(),
    ]);
    const missing = describeMissingValues(columns, countries);
    if (missing) return { ok: false, message: `Fill in the missing values first: ${missing}.` };
  }
  await setMaintenance(active === true);
  return { ok: true, message: active ? "Maintenance started." : "Maintenance ended." };
}

export async function changeModeAvailability(mode: GameMode, enabled: boolean) {
  await requireAdmin();
  if (!GAME_MODES.includes(mode)) return { ok: false, message: "There is no such mode." };
  await setModeEnabled(mode, enabled === true);
  return { ok: true, message: "Mode updated." };
}

export async function saveCountry(data: FormData) {
  await requireAdmin();
  if (!(await getCatalogState()).maintenance) return MAINTENANCE_REQUIRED;
  const columns = await createMongoGameConfigRepository().getAttributes();
  const country = parseCountry(data, columns);
  if (!country.ok) return country;

  if (await countryNameTaken(country.slug, country.name)) {
    return { ok: false, message: "Another country already uses this name." };
  }
  if (!(await updateCountry(country.slug, country.name, country.attributes))) {
    return { ok: false, message: "This country no longer exists." };
  }
  await catalogChanged(CATALOG_CACHE_TAGS.entities);
  return { ok: true, message: "Country saved." };
}

export async function createCountry(data: FormData) {
  await requireAdmin();
  if (!(await getCatalogState()).maintenance) return MAINTENANCE_REQUIRED;
  const name = countrySchema.shape.name.safeParse(data.get("name"));
  if (!name.success) return { ok: false as const, message: "Enter a country name (up to 160 characters)." };

  const slug = await chooseSlug(name.data, slugTaken);
  if (await countryNameTaken(slug, name.data)) {
    return { ok: false as const, message: "Another country already uses this name." };
  }
  await insertCountry({
    name: name.data,
    slug,
    // Left empty on purpose: maintenance cannot end until an admin fills in every column.
    attributes: {},
    publishedAt: new Date(),
  });
  await catalogChanged(CATALOG_CACHE_TAGS.entities);
  return { ok: true as const, slug, message: "Country added. Fill in its values." };
}

export async function deleteCountry(slug: string) {
  await requireAdmin();
  if (!(await getCatalogState()).maintenance) return MAINTENANCE_REQUIRED;
  // Arguments of a Server Action are untrusted: an object here would become a MongoDB query operator.
  const target = countrySchema.shape.slug.safeParse(slug);
  const removed = target.success && await removeCountry(target.data);
  if (!removed) return { ok: false as const, message: "This country no longer exists." };
  if (removed.mediaKey) {
    await createS3ObjectStorage().deleteObject(removed.mediaKey).catch((error: unknown) => {
      console.error("Could not delete the border image", error);
    });
  }
  await catalogChanged(CATALOG_CACHE_TAGS.entities);
  return { ok: true as const, message: "Country deleted." };
}

export async function changeColumn(data: FormData) {
  await requireAdmin();
  if (!(await getCatalogState()).maintenance) return MAINTENANCE_REQUIRED;
  const config = createMongoGameConfigRepository();
  const change = await prepareColumns(data, await config.getAttributes());
  if (!change.ok) return change;

  // Values first: a failure in between leaves an unused value, never a column without values.
  if (change.fill) await fillMissingValues(change.fill.key, change.fill.value);
  // Same order for a delete: if it stops halfway, the column is still listed and can be deleted again.
  if (change.deletedKey) await removeColumnValues(change.deletedKey);
  await config.saveAttributes(change.columns);
  await catalogChanged(CATALOG_CACHE_TAGS.gameConfig, CATALOG_CACHE_TAGS.entities);
  return { ok: true, message: change.deletedKey ? "Column deleted." : "Columns updated." };
}

export async function saveColumnValues(data: FormData) {
  await requireAdmin();
  if (!(await getCatalogState()).maintenance) return MAINTENANCE_REQUIRED;
  const change = parseColumnValues(data, await createMongoGameConfigRepository().getAttributes());
  if (!change.ok) return change;

  await setColumnValues(change.key, change.values);
  await catalogChanged(CATALOG_CACHE_TAGS.entities);
  return { ok: true, message: "Values saved." };
}
