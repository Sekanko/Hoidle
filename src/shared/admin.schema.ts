import { z } from "zod";

import { type AttributeDefinition, type AttributeType, attributeDefinitionSchema } from "./game-config.schema";
import { SLUG_PATTERN } from "./slug";

export function supportsOptions(type: AttributeType) {
  return type === "exact" || type === "array";
}

/** Dashes stand for "no value" in the game, so they never count as one. */
export const PLACEHOLDER_VALUES = ["-", "–", "—"];

export function isMissingValue(value: unknown) {
  return value === undefined || value === null || PLACEHOLDER_VALUES.includes(value as string);
}

const text = z.string().trim().min(1).max(160);
const list = z.string().trim().transform((raw) => raw ? raw.split(",") : [])
  .pipe(z.array(text).max(200))
  .refine((items) => new Set(items).size === items.length, "Remove duplicate entries.");

const key = attributeDefinitionSchema.shape.key.max(64)
  .refine((value) => value !== "prototype" && !Object.hasOwn(Object.prototype, value),
    "Choose another column key.");
const details = {
  key,
  label: text,
  options: list.optional(),
  /** Written to every country without a value; left out, those countries stay unset. */
  fill: z.string().optional(),
};

export const columnChangeSchema = z.discriminatedUnion("intent", [
  z.strictObject({ intent: z.literal("add"), ...details, type: attributeDefinitionSchema.shape.type }),
  z.strictObject({ intent: z.literal("edit"), ...details }),
  z.strictObject({ intent: z.literal("fill"), key, fill: z.string() }),
  z.strictObject({ intent: z.enum(["up", "down", "delete"]), key }),
]);

export const countrySchema = z.object({
  slug: z.string().max(120).regex(SLUG_PATTERN),
  name: text,
});

function optionSchema(options?: string[]) {
  return text.refine((value) =>
    !isMissingValue(value) && (!options?.length || options.includes(value)));
}

export function attributeValueSchema({ type, options }: AttributeDefinition) {
  switch (type) {
    case "exact": return optionSchema(options);
    case "array": return z.array(optionSchema(options));
    case "number": return z.number();
    case "boolean": return z.boolean();
  }
}

export function attributeInputSchema(column: AttributeDefinition) {
  switch (column.type) {
    case "number":
      return z.string().trim().regex(/^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i)
        .transform(Number).pipe(z.number());
    case "boolean":
      return z.enum(["true", "false"]).transform((value) => value === "true");
    case "array":
      return list.pipe(z.array(optionSchema(column.options)));
    case "exact":
      return attributeValueSchema(column);
  }
}
