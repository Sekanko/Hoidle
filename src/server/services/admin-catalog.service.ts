import "server-only";

import {
  attributeInputSchema,
  attributeValueSchema,
  columnChangeSchema,
  countrySchema,
  supportsOptions,
} from "@/shared/admin.schema";
import type { AttributeDefinition } from "@/shared/game-config.schema";
import type { AttributeValue } from "@/shared/guess.schema";

import { getStoredValues } from "../db/repositories/admin.repository";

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
    const value = attributeInputSchema(column).safeParse(input[`value.${column.key}`]);
    if (!value.success) {
      return { ok: false, message: `Check the value for ${column.label}.` } as const;
    }
    attributes[column.key] = value.data;
  }
  return { ok: true, ...country.data, attributes } as const;
}

export async function prepareColumns(data: FormData, current: AttributeDefinition[]) {
  const result = columnChangeSchema.safeParse(fields(data));
  if (!result.success) {
    return { ok: false, message: "Check the key, label, type and comma-separated options." } as const;
  }
  const change = result.data;
  const { intent, key } = change;
  const columns = [...current];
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
    // Re-adding a hidden key must not reinterpret the values stored under it.
    if (intent === "add" || options?.length) {
      const schema = attributeValueSchema(column);
      const stored = await getStoredValues(key);
      if (stored.some((value) => !schema.safeParse(value).success)) {
        return { ok: false, message: "The type or options conflict with existing country values." } as const;
      }
    }
    columns[order] = column;
  } else if (intent === "hide") {
    columns.splice(index, 1);
  } else {
    const target = index + (intent === "up" ? -1 : 1);
    if (!columns[target]) {
      return { ok: false, message: "The column cannot move any further." } as const;
    }
    [columns[index], columns[target]] = [columns[target], columns[index]];
  }
  return { ok: true, columns: columns.map((column, order) => ({ ...column, order })) } as const;
}
