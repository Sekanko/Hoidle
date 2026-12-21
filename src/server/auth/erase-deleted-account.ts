import "server-only";

import { SEKANKO_PROVIDER_ID } from "./account-access.service";
import {
  createMongoAuthRepository,
  type AuthRepository,
  type ProviderIdentity,
} from "../db/repositories/auth.repository";
import { deleteResultsOfUser } from "../db/repositories/results.repository";

type Deps = {
  findUserIdByAccount: AuthRepository["findUserIdByAccount"];
  deleteUserRecords: AuthRepository["deleteUserRecords"];
  deleteResults: (userId: string) => Promise<void>;
};

/**
 * Removes the local profile, sessions and saved results of a SekankoAuth subject.
 * A subject this app has never seen is a no-op, so a repeated notice stays safe.
 */
export async function eraseDeletedAccount(subject: string, deps: Deps = defaultDeps()): Promise<void> {
  const identity: ProviderIdentity = { provider: SEKANKO_PROVIDER_ID, providerAccountId: subject };
  const userId = await deps.findUserIdByAccount(identity);
  if (!userId) return;
  await deps.deleteResults(userId);
  await deps.deleteUserRecords(userId);
}

function defaultDeps(): Deps {
  const repository = createMongoAuthRepository();
  return {
    findUserIdByAccount: (identity) => repository.findUserIdByAccount(identity),
    deleteUserRecords: (userId) => repository.deleteUserRecords(userId),
    deleteResults: deleteResultsOfUser,
  };
}
