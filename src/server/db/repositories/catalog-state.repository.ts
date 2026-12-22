import "server-only";

import { connectToDatabase } from "../connection";
import { GAME_CONFIG_ID, GameConfigModel } from "../models/game-config.model";

export type CatalogState = {
  /** While on, nobody can play and the catalog can be edited. */
  maintenance: boolean;
  /** Grows with every catalog edit, so saved boards from an older catalog can be recognized. */
  revision: number;
};

/** Never cached: switching maintenance has to stop guesses at once. */
export async function getCatalogState(): Promise<CatalogState> {
  await connectToDatabase();
  const config = await GameConfigModel
    .findById(GAME_CONFIG_ID, { maintenance: 1, revision: 1 })
    .lean();
  return { maintenance: config?.maintenance ?? false, revision: config?.revision ?? 0 };
}

export async function setMaintenance(maintenance: boolean): Promise<void> {
  await connectToDatabase();
  await GameConfigModel.updateOne({ _id: GAME_CONFIG_ID }, { $set: { maintenance } }, { upsert: true });
}

export async function bumpCatalogRevision(): Promise<void> {
  await connectToDatabase();
  await GameConfigModel.updateOne({ _id: GAME_CONFIG_ID }, { $inc: { revision: 1 } }, { upsert: true });
}
