"use server";

import "server-only";

import { updateTag } from "next/cache";

import { requireAdmin } from "@/server/auth/current-user";
import {
  countryNameTaken,
  insertCountry,
  removeCountry,
  slugTaken,
  updateCountry,
} from "@/server/db/repositories/admin.repository";
import { createMongoGameConfigRepository } from "@/server/db/repositories/game-config.repository";
import {
  chooseSlug,
  defaultAttributes,
  parseCountry,
  prepareColumns,
} from "@/server/services/admin-catalog.service";
import { CATALOG_CACHE_TAGS } from "@/server/services/game-catalog.service";
import { createS3ObjectStorage } from "@/server/storage/s3-object-storage";
import { countrySchema } from "@/shared/admin.schema";

export async function saveCountry(data: FormData) {
  await requireAdmin();
  const columns = await createMongoGameConfigRepository().getAttributes();
  const country = parseCountry(data, columns);
  if (!country.ok) return country;

  if (await countryNameTaken(country.slug, country.name)) {
    return { ok: false, message: "Another country already uses this name." };
  }
  if (!(await updateCountry(country.slug, country.name, country.attributes))) {
    return { ok: false, message: "This country no longer exists." };
  }
  updateTag(CATALOG_CACHE_TAGS.entities);
  return { ok: true, message: "Country saved." };
}

export async function createCountry(data: FormData) {
  await requireAdmin();
  const name = countrySchema.shape.name.safeParse(data.get("name"));
  if (!name.success) return { ok: false as const, message: "Enter a country name (up to 160 characters)." };

  const columns = await createMongoGameConfigRepository().getAttributes();
  const slug = await chooseSlug(name.data, slugTaken);
  if (await countryNameTaken(slug, name.data)) {
    return { ok: false as const, message: "Another country already uses this name." };
  }
  await insertCountry({
    name: name.data,
    slug,
    attributes: defaultAttributes(columns),
    publishedAt: new Date(),
  });
  updateTag(CATALOG_CACHE_TAGS.entities);
  return { ok: true as const, slug, message: "Country added." };
}

export async function deleteCountry(slug: string) {
  await requireAdmin();
  const removed = await removeCountry(slug);
  if (!removed) return { ok: false as const, message: "This country no longer exists." };
  if (removed.mediaKey) {
    await createS3ObjectStorage().deleteObject(removed.mediaKey).catch((error: unknown) => {
      console.error("Could not delete the border image", error);
    });
  }
  updateTag(CATALOG_CACHE_TAGS.entities);
  return { ok: true as const, message: "Country deleted." };
}

export async function changeColumn(data: FormData) {
  await requireAdmin();
  const config = createMongoGameConfigRepository();
  const change = await prepareColumns(data, await config.getAttributes());
  if (!change.ok) return change;

  await config.saveAttributes(change.columns);
  updateTag(CATALOG_CACHE_TAGS.gameConfig);
  return { ok: true, message: "Columns updated." };
}
