import "server-only";

import { z } from "zod";

const serverEnvSchema = z.object({
  MONGODB_URI: z
    .string()
    .regex(/^mongodb(\+srv)?:\/\/.+/, "must be a mongodb:// or mongodb+srv:// URI"),
  DAILY_SEED_SECRET: z.string().min(16, "must be at least 16 characters long"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

/**
 * Validates a single server env var on every call, so scripts only need the variables they use
 * and prerendered code never captures stale values.
 */
export function getServerEnv<K extends keyof ServerEnv>(
  key: K,
  source: Record<string, string | undefined> = process.env,
): ServerEnv[K] {
  const result = serverEnvSchema.shape[key].safeParse(source[key]);
  if (!result.success) {
    const reason = source[key] === undefined ? "is not set" : result.error.issues[0].message;
    throw new Error(`Invalid server environment: ${key} ${reason}`);
  }
  return result.data as ServerEnv[K];
}
