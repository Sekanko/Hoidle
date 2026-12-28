import "server-only";

import { PLACEHOLDER_VALUES } from "@/shared/admin.schema";
import type { AttributeValue, GuessOption } from "@/shared/guess.schema";

import { connectToDatabase } from "../connection";
import { EntityModel } from "../models/entity.model";
import { invalidateActiveEntitiesCache } from "./entity.repository";

export async function listCountries(): Promise<(GuessOption & { attributes: Record<string, unknown> })[]> {
  await connectToDatabase();
  // Include unpublished countries. A rename should not change the default selection.
  const rows = await EntityModel.find({}, { name: 1, slug: 1, attributes: 1, _id: 0 })
    .collation({ locale: "en", strength: 2 })
    .sort({ name: 1 })
    .lean();
  return rows.map(({ name, slug, attributes }) => ({
    name, slug, attributes: (attributes ?? {}) as Record<string, unknown>,
  }));
}

export async function countryNameTaken(slug: string, name: string) {
  await connectToDatabase();
  const match = await EntityModel.exists({ name, slug: { $ne: slug } })
    .collation({ locale: "en", strength: 2 });
  return Boolean(match);
}

export async function insertCountry(input: {
  name: string;
  slug: string;
  attributes: Record<string, AttributeValue>;
  publishedAt: Date;
}) {
  await connectToDatabase();
  await EntityModel.create({ ...input, isActive: true, media: null });
  invalidateActiveEntitiesCache();
}

export async function slugTaken(slug: string) {
  await connectToDatabase();
  return Boolean(await EntityModel.exists({ slug }));
}

/** Returns the removed border image key, or `null` when the country did not exist. */
export async function removeCountry(slug: string): Promise<{ mediaKey: string | null } | null> {
  await connectToDatabase();
  const document = await EntityModel.findOneAndDelete({ slug }).lean();
  invalidateActiveEntitiesCache();
  if (!document) return null;
  return { mediaKey: document.media?.s3Key ?? null };
}

export async function updateCountry(
  slug: string,
  name: string,
  attributes: Record<string, AttributeValue>,
) {
  await connectToDatabase();
  // Replacing the Mixed object here would erase values of columns that are no longer defined.
  const fields = Object.entries(attributes).map(([key, value]) => [`attributes.${key}`, value]);
  const result = await EntityModel.updateOne(
    { slug },
    { $set: { name, ...Object.fromEntries(fields) } },
    { runValidators: true },
  );
  invalidateActiveEntitiesCache();
  return result.matchedCount > 0;
}

export async function getStoredValues(key: string): Promise<unknown[]> {
  await connectToDatabase();
  const path = `attributes.${key}`;
  const rows = await EntityModel.find({ [path]: { $exists: true } }, { [path]: 1, _id: 0 }).lean();
  return rows.map(({ attributes }) => (attributes as Record<string, unknown>)[key]);
}

/** Gives every country without a value (or with a placeholder dash) the same starting value. */
export async function fillMissingValues(key: string, value: AttributeValue): Promise<void> {
  await connectToDatabase();
  const path = `attributes.${key}`;
  // Matching null also matches documents where the field does not exist.
  await EntityModel.updateMany({ [path]: { $in: [null, ...PLACEHOLDER_VALUES] } }, { $set: { [path]: value } });
  invalidateActiveEntitiesCache();
}

/** Permanently removes one column's values from every country. */
export async function removeColumnValues(key: string): Promise<void> {
  await connectToDatabase();
  const path = `attributes.${key}`;
  await EntityModel.updateMany({ [path]: { $exists: true } }, { $unset: { [path]: "" } });
  invalidateActiveEntitiesCache();
}

/** Sets one column on many countries; slugs that no longer exist are ignored. */
export async function setColumnValues(key: string, values: ReadonlyMap<string, AttributeValue>): Promise<void> {
  await connectToDatabase();
  await EntityModel.bulkWrite([...values].map(([slug, value]) => ({
    updateOne: { filter: { slug }, update: { $set: { [`attributes.${key}`]: value } } },
  })));
  invalidateActiveEntitiesCache();
}
