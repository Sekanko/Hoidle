import "server-only";

import { z } from "zod";

const serverEnvSchema = z.object({
  MONGODB_URI: z
    .string()
    .regex(/^mongodb(\+srv)?:\/\/.+/, "MONGODB_URI must be a mongodb:// or mongodb+srv:// URI"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

/** Parses server env vars on every call so prerendered code never captures stale values. */
export function getServerEnv(
  source: Record<string, string | undefined> = process.env,
): ServerEnv {
  const result = serverEnvSchema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid server environment: ${issues}`);
  }
  return result.data;
}
