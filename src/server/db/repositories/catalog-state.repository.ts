import "server-only";

import { GAME_MODES, type GameMode } from "@/shared/game-modes";

import { connectToDatabase } from "../connection";
import { GAME_CONFIG_ID, GameConfigModel } from "../models/game-config.model";

export type CatalogState = {
  /** While on, nobody can play and the catalog can be edited. */
  maintenance: boolean;
  /** Grows with every catalog edit, so saved boards from an older catalog can be recognized. */
  revision: number;
  /** Modes an admin turned off; they stay off after maintenance ends. */
  disabledModes: GameMode[];
};

/** Never cached: switching maintenance or a mode has to stop guesses at once. */
export async function getCatalogState(): Promise<CatalogState> {
  await connectToDatabase();
  const config = await GameConfigModel
    .findById(GAME_CONFIG_ID, { maintenance: 1, revision: 1, disabledModes: 1 })
    .lean();
  return {
    maintenance: config?.maintenance ?? false,
    revision: config?.revision ?? 0,
    disabledModes: GAME_MODES.filter((mode) => config?.disabledModes?.includes(mode)),
  };
}

export async function setMaintenance(maintenance: boolean): Promise<void> {
  await connectToDatabase();
  await GameConfigModel.updateOne({ _id: GAME_CONFIG_ID }, { $set: { maintenance } }, { upsert: true });
}

export async function setModeEnabled(mode: GameMode, enabled: boolean): Promise<void> {
  await connectToDatabase();
  await GameConfigModel.updateOne(
    { _id: GAME_CONFIG_ID },
    enabled ? { $pull: { disabledModes: mode } } : { $addToSet: { disabledModes: mode } },
    { upsert: true },
  );
}

export async function bumpCatalogRevision(): Promise<void> {
  await connectToDatabase();
  await GameConfigModel.updateOne({ _id: GAME_CONFIG_ID }, { $inc: { revision: 1 } }, { upsert: true });
}
