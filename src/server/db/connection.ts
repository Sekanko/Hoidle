import "server-only";

import mongoose from "mongoose";

import { getServerEnv } from "../env";

type ConnectionCache = { promise: Promise<typeof mongoose> | null };

// Survives dev hot reloads, which would otherwise open a new pool per edit.
const globalForMongoose = globalThis as typeof globalThis & {
  mongooseConnection?: ConnectionCache;
};
const cache = (globalForMongoose.mongooseConnection ??= { promise: null });

export function connectToDatabase(uri = getServerEnv("MONGODB_URI")): Promise<typeof mongoose> {
  cache.promise ??= mongoose.connect(uri, { serverSelectionTimeoutMS: 5_000 }).catch((error) => {
    cache.promise = null;
    throw error;
  });
  return cache.promise;
}

export async function disconnectFromDatabase(): Promise<void> {
  cache.promise = null;
  await mongoose.disconnect();
}
