"use server";

import "server-only";

import { updateTag } from "next/cache";

import { requireAdmin } from "@/server/auth/current-user";
import { countryNameTaken, updateCountry } from "@/server/db/repositories/admin.repository";
import { createMongoGameConfigRepository } from "@/server/db/repositories/game-config.repository";
import { parseCountry, prepareColumns } from "@/server/services/admin-catalog.service";
import { CATALOG_CACHE_TAGS } from "@/server/services/game-catalog.service";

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

export async function changeColumn(data: FormData) {
  await requireAdmin();
  const config = createMongoGameConfigRepository();
  const change = await prepareColumns(data, await config.getAttributes());
  if (!change.ok) return change;

  await config.saveAttributes(change.columns);
  updateTag(CATALOG_CACHE_TAGS.gameConfig);
  return { ok: true, message: "Columns updated." };
}
