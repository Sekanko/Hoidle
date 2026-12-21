import { z } from "zod";

export const ATTRIBUTE_TYPES = ["exact", "array", "number", "boolean"] as const;

export const attributeDefinitionSchema = z.object({
  key: z.string().regex(/^[a-zA-Z][a-zA-Z0-9]*$/, "Key must be alphanumeric camelCase"),
  label: z.string().trim().min(1),
  type: z.enum(ATTRIBUTE_TYPES),
  options: z.array(z.string().trim().min(1)).optional(),
  order: z.number().int().nonnegative(),
});

export type AttributeType = (typeof ATTRIBUTE_TYPES)[number];
export type AttributeDefinition = z.infer<typeof attributeDefinitionSchema>;
