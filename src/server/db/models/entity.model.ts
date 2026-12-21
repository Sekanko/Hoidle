import "server-only";

import { type InferSchemaType, model, models, Schema } from "mongoose";

import { SLUG_PATTERN } from "@/shared/slug";

const cropFocusSchema = new Schema(
  {
    x: { type: Number, min: 0, max: 1, required: true },
    y: { type: Number, min: 0, max: 1, required: true },
    rotation: { type: Number, default: 0 },
  },
  { _id: false },
);

const mediaSchema = new Schema(
  {
    s3Key: { type: String, required: true },
    cropFocus: { type: cropFocusSchema, required: true },
  },
  { _id: false },
);

const entitySchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, match: SLUG_PATTERN },
    media: { type: mediaSchema, default: null },
    publishedAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
    // Keyed by GameConfig.attributes[].key; definitions removed from GameConfig are simply ignored.
    attributes: { type: Schema.Types.Mixed, default: () => ({}) },
  },
  { timestamps: true, minimize: false, collection: "entities" },
);

entitySchema.index({ isActive: 1, publishedAt: 1 });

export type EntityDocument = InferSchemaType<typeof entitySchema>;

const createEntityModel = () => model("Entity", entitySchema);

// Reuses the compiled model across dev hot reloads instead of recompiling it.
export const EntityModel =
  (models.Entity as ReturnType<typeof createEntityModel> | undefined) ?? createEntityModel();
