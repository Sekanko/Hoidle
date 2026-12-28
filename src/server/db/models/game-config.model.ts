import "server-only";

import { type InferSchemaType, model, models, Schema } from "mongoose";

import { ATTRIBUTE_TYPES } from "@/shared/game-config.schema";
import { GAME_MODES } from "@/shared/game-modes";

export const GAME_CONFIG_ID = "game-config";

const attributeDefinitionSchema = new Schema(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    type: { type: String, enum: ATTRIBUTE_TYPES, required: true },
    options: { type: [String], default: undefined },
    order: { type: Number, required: true },
  },
  { _id: false },
);

const gameConfigSchema = new Schema(
  {
    _id: { type: String, default: GAME_CONFIG_ID },
    attributes: { type: [attributeDefinitionSchema], default: [] },
    maintenance: { type: Boolean, default: false },
    revision: { type: Number, default: 0 },
    disabledModes: { type: [String], enum: GAME_MODES, default: [] },
  },
  { timestamps: true, collection: "gameconfig" },
);

export type GameConfigDocument = InferSchemaType<typeof gameConfigSchema>;

const createGameConfigModel = () => model("GameConfig", gameConfigSchema);

// Reuses the compiled model across dev hot reloads instead of recompiling it.
export const GameConfigModel =
  (models.GameConfig as ReturnType<typeof createGameConfigModel> | undefined) ??
  createGameConfigModel();
