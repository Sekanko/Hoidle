import type { NextRequest } from "next/server";

import { getCatalogState } from "@/server/db/repositories/catalog-state.repository";
import { createMongoEntityRepository } from "@/server/db/repositories/entity.repository";
import { getServerEnv } from "@/server/env";
import { enforceRateLimit, RATE_LIMITS } from "@/server/rate-limit";
import { getClueImage } from "@/server/services/clue-image.service";
import { WEBP_CONTENT_TYPE } from "@/server/services/image-processor.service";
import { createS3ObjectStorage } from "@/server/storage/s3-object-storage";
import { clueImageQuerySchema } from "@/shared/clue-image.schema";

// The clue changes at Warsaw midnight and must not be kept by shared caches or CDNs.
const NO_STORE = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(request: NextRequest): Promise<Response> {
  const limited = enforceRateLimit(request, RATE_LIMITS.clueImage);
  if (limited) return limited;

  const parsed = clueImageQuerySchema.safeParse({
    mode: request.nextUrl.searchParams.get("mode") ?? undefined,
  });
  if (!parsed.success) return textResponse(400, "Expected ?mode= with a known mode.");

  try {
    const { maintenance, disabledModes } = await getCatalogState();
    if (disabledModes.includes(parsed.data.mode)) return textResponse(503, "This mode is turned off for now.");
    if (maintenance) return textResponse(503, "Hoidle is under maintenance.");
    const outcome = await getClueImage(parsed.data.mode, {
      entities: createMongoEntityRepository(),
      storage: createS3ObjectStorage(),
      secret: getServerEnv("DAILY_SEED_SECRET"),
      now: new Date(),
    });

    if (outcome.ok) {
      return new Response(new Uint8Array(outcome.image), {
        headers: { ...NO_STORE, "Content-Type": WEBP_CONTENT_TYPE },
      });
    }
    if (outcome.code === "UNSUPPORTED_MODE") return textResponse(404, "This mode has no clue image.");
    if (outcome.code === "NO_PUZZLE") return textResponse(503, "Today's puzzle is not available yet.");
    console.error("Clue image is missing from object storage");
    return textResponse(500, "Something went wrong while loading the clue.");
  } catch (error) {
    console.error("Clue image failed", error);
    return textResponse(500, "Something went wrong while loading the clue.");
  }
}

function textResponse(status: number, message: string): Response {
  return new Response(message, {
    status,
    headers: { ...NO_STORE, "Content-Type": "text/plain; charset=utf-8" },
  });
}
