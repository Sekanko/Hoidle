import "server-only";

import { z } from "zod";

const serverEnvSchema = z.object({
  MONGODB_URI: z
    .string()
    .regex(/^mongodb(\+srv)?:\/\/.+/, "must be a mongodb:// or mongodb+srv:// URI"),
  DAILY_SEED_SECRET: z.string().min(16, "must be at least 16 characters long"),
  S3_ENDPOINT: z.url({ protocol: /^https?$/, error: "must be an http(s) URL" }),
  S3_REGION: z.string().min(1).default("us-east-1"),
  S3_ACCESS_KEY_ID: z.string().min(1, "must not be empty"),
  S3_SECRET_ACCESS_KEY: z.string().min(1, "must not be empty"),
  S3_BUCKET_NAME: z
    .string()
    .regex(/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/, "must be a valid S3 bucket name"),
  AUTH_SECRET: z.string().min(32, "must be at least 32 characters long"),
  // Must equal the issuer advertised by SekankoAuth character for character (iss is compared verbatim).
  AUTH_SEKANKO_ISSUER: z.url({ protocol: /^https?$/, error: "must be an http(s) URL" }),
  AUTH_SEKANKO_ID: z.string().min(1, "must not be empty"),
  AUTH_SEKANKO_SECRET: z.string().min(1, "must not be empty"),
  AUTH_ADMIN_ROLE: z.string().min(1).default("ROLE_HOIDLE_ADMIN"),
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
