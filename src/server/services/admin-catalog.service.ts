import "server-only";

import {
  attributeInputSchema,
  attributeValueSchema,
  columnChangeSchema,
  countrySchema,
  isMissingValue,
  supportsOptions,
} from "@/shared/admin.schema";
import type { AttributeDefinition } from "@/shared/game-config.schema";
import type { AttributeValue } from "@/shared/guess.schema";
import { SLUG_PATTERN, slugify } from "@/shared/slug";

import { getStoredValues } from "../db/repositories/admin.repository";

export const MAINTENANCE_REQUIRED = {
  ok: false,
  message: "Start maintenance before editing the catalog.",
} as const;

/** Text for an admin form field, or `null` when the stored value is missing or no longer valid. */
export function toInputValue(column: AttributeDefinition, stored: unknown): string | null {
  const parsed = attributeValueSchema(column).safeParse(stored);
  if (!parsed.success) return null;
  return Array.isArray(parsed.data) ? parsed.data.join(", ") : String(parsed.data);
}

/** The columns a country still needs a valid value for. */
export function missingColumns(
  columns: readonly AttributeDefinition[],
  attributes: Record<string, unknown>,
): AttributeDefinition[] {
  return columns.filter((column) =>
    !attributeValueSchema(column).safeParse(attributes[column.key]).success);
}

const MAX_LISTED = 5;

/** Names the countries that still lack a valid value for a column, or `null` when the catalog is complete. */
export function describeMissingValues(
  columns: readonly AttributeDefinition[],
  countries: readonly { name: string; attributes: Record<string, unknown> }[],
): string | null {
  const incomplete = countries.flatMap(({ name, attributes }) => {
    const missing = missingColumns(columns, attributes);
    return missing.length ? [`${name} (${missing.map((column) => column.label).join(", ")})`] : [];
  });
  if (incomplete.length === 0) return null;
  const rest = incomplete.length - MAX_LISTED;
  return incomplete.slice(0, MAX_LISTED).join("; ") + (rest > 0 ? `; and ${rest} more` : "");
}

export async function chooseSlug(name: string, taken: (slug: string) => Promise<boolean>) {
  const base = slugify(name) || "country";
  if (!(await taken(base))) return base;
  for (let suffix = 2; suffix < 1000; suffix += 1) {
    const candidate = `${base}-${suffix}`;
    if (!(await taken(candidate))) return candidate;
  }
  throw new Error(`Could not choose a slug for ${name}`);
}

function fields(data: FormData) {
  const entries = new Map<string, string>();
  for (const [key, value] of data) {
    if (key.startsWith("$ACTION_")) continue;
    if (entries.has(key) || typeof value !== "string") return null;
    entries.set(key, value);
  }
  return Object.fromEntries(entries);
}

export function parseCountry(data: FormData, columns: AttributeDefinition[]) {
  const input = fields(data);
  const country = countrySchema.safeParse(input);
  if (!input || !country.success) {
    return { ok: false, message: "Select a country and enter a name (up to 160 characters)." } as const;
  }
  if (Object.keys(input).length !== columns.length + 2) {
    return { ok: false, message: "The columns have changed. Reload the page and try again." } as const;
  }

  const attributes: Record<string, AttributeValue> = {};
  for (const column of columns) {
    // The form marks a field nobody filled in yet, so saving other fields does not invent a value.
    if (`unset.${column.key}` in input) continue;
    const value = attributeInputSchema(column).safeParse(input[`value.${column.key}`]);
    if (!value.success) {
      return { ok: false, message: `Check the value for ${column.label}.` } as const;
    }
    attributes[column.key] = value.data;
  }
  return { ok: true, ...country.data, attributes } as const;
}

export function parseColumnValues(data: FormData, columns: AttributeDefinition[]) {
  const { key, ...input } = fields(data) ?? {};
  const column = columns.find((candidate) => candidate.key === key);
  if (!column) return { ok: false, message: "This column no longer exists." } as const;

  const values = new Map<string, AttributeValue>();
  const schema = attributeInputSchema(column);
  for (const [name, raw] of Object.entries(input)) {
    const slug = name.replace(/^value\./, "");
    const value = schema.safeParse(raw);
    if (!SLUG_PATTERN.test(slug) || !value.success) {
      return { ok: false, message: `Check the value for ${slug}.` } as const;
    }
    values.set(slug, value.data);
  }
  if (values.size === 0) return { ok: false, message: "There are no countries to update." } as const;
  return { ok: true, key: column.key, values } as const;
}

const INVALID_FILL = { ok: false, message: "Enter a valid starting value." } as const;

export async function prepareColumns(data: FormData, current: AttributeDefinition[]) {
  const result = columnChangeSchema.safeParse(fields(data));
  if (!result.success) {
    return { ok: false, message: "Check the key, label, type and comma-separated options." } as const;
  }
  const change = result.data;
  const { intent, key } = change;
  const columns = [...current];
  let fill: { key: string; value: AttributeValue } | undefined;
  const index = columns.findIndex((column) => column.key === key);
  if (intent === "add" && index !== -1) {
    return { ok: false, message: "That column key is already in use." } as const;
  }
  if (intent !== "add" && index === -1) {
    return { ok: false, message: "This column no longer exists." } as const;
  }

  if (intent === "add" || intent === "edit") {
    const type = intent === "add" ? change.type : columns[index].type;
    const options = change.options;
    if (options?.length && !supportsOptions(type)) {
      return { ok: false, message: "Only text and list columns support options." } as const;
    }
    const order = intent === "add" ? columns.length : index;
    const column = { key, label: change.label, type, order, ...(options?.length && { options }) };
    // Keys hidden before columns could be deleted may still have values; adding one must not reinterpret them.
    if (intent === "add" || options?.length) {
      const schema = attributeValueSchema(column);
      const stored = await getStoredValues(key);
      if (stored.some((value) => !isMissingValue(value) && !schema.safeParse(value).success)) {
        return { ok: false, message: "The type or options conflict with existing country values." } as const;
      }
    }
    if (change.fill !== undefined) {
      const value = attributeInputSchema(column).safeParse(change.fill);
      if (!value.success) return INVALID_FILL;
      fill = { key, value: value.data };
    }
    columns[order] = column;
  } else if (change.intent === "fill") {
    const value = attributeInputSchema(columns[index]).safeParse(change.fill);
    if (!value.success) return INVALID_FILL;
    fill = { key, value: value.data };
  } else if (intent === "delete") {
    columns.splice(index, 1);
  } else {
    const target = index + (intent === "up" ? -1 : 1);
    if (!columns[target]) {
      return { ok: false, message: "The column cannot move any further." } as const;
    }
    [columns[index], columns[target]] = [columns[target], columns[index]];
  }
  return {
    ok: true,
    columns: columns.map((column, order) => ({ ...column, order })),
    fill,
    deletedKey: intent === "delete" ? key : undefined,
  } as const;
}
