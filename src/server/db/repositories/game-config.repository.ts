import "server-only";

import {
  type AttributeDefinition,
  attributeDefinitionSchema,
} from "@/shared/game-config.schema";

import { connectToDatabase } from "../connection";
import { GAME_CONFIG_ID, GameConfigModel } from "../models/game-config.model";

export interface GameConfigRepository {
  /** Attribute definitions sorted by `order`; empty when the config was never saved. */
  getAttributes(): Promise<AttributeDefinition[]>;
  saveAttributes(attributes: readonly AttributeDefinition[]): Promise<void>;
}

export function createMongoGameConfigRepository(): GameConfigRepository {
  return {
    async getAttributes() {
      await connectToDatabase();
      const config = await GameConfigModel.findById(GAME_CONFIG_ID).lean();
      return sortByOrder(
        (config?.attributes ?? []).map((attribute) => attributeDefinitionSchema.parse(attribute)),
      );
    },

    async saveAttributes(attributes) {
      const validated = sortByOrder(
        attributes.map((attribute) => attributeDefinitionSchema.parse(attribute)),
      );
      await connectToDatabase();
      await GameConfigModel.updateOne(
        { _id: GAME_CONFIG_ID },
        { $set: { attributes: validated } },
        { upsert: true, runValidators: true },
      );
    },
  };
}

function sortByOrder(attributes: AttributeDefinition[]): AttributeDefinition[] {
  return attributes.toSorted((a, b) => a.order - b.order);
}
