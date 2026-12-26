import { getCurrentUser } from "@/server/auth/current-user";
import { getCatalogState } from "@/server/db/repositories/catalog-state.repository";
import { createMongoEntityRepository } from "@/server/db/repositories/entity.repository";
import { createMongoGameConfigRepository } from "@/server/db/repositories/game-config.repository";
import { recordGuess } from "@/server/db/repositories/results.repository";
import { getServerEnv } from "@/server/env";
import { enforceRateLimit, RATE_LIMITS } from "@/server/rate-limit";
import { readLimitedText } from "@/server/request-guards";
import { submitGuess } from "@/server/services/guess.service";
import {
  type GuessErrorCode,
  type GuessErrorResponse,
  type GuessResponse,
  guessRequestSchema,
} from "@/shared/guess.schema";

const MAX_BODY_BYTES = 4_096;
const NO_STORE = { "Cache-Control": "no-store" };

const ERRORS: Record<GuessErrorCode, { status: number; message: string }> = {
  INVALID_REQUEST: { status: 400, message: "Expected { mode, slug } with a known mode." },
  PLAYER_CHANGED: { status: 409, message: "Your account changed. Reload the page before guessing again." },
  UNKNOWN_ENTITY: { status: 422, message: "There is no such country to guess." },
  NO_PUZZLE: { status: 503, message: "Today's puzzle is not available yet." },
  MAINTENANCE: { status: 503, message: "Hoidle is under maintenance. Please try again later." },
  MODE_DISABLED: { status: 503, message: "This mode is turned off for now." },
  INTERNAL: { status: 500, message: "Something went wrong while checking the guess." },
};

export async function POST(request: Request): Promise<Response> {
  const limited = enforceRateLimit(request, RATE_LIMITS.guess);
  if (limited) return limited;

  const parsed = guessRequestSchema.safeParse(await readJson(request));
  if (!parsed.success) return errorResponse("INVALID_REQUEST");

  try {
    const { maintenance, revision, disabledModes } = await getCatalogState();
    if (maintenance) return errorResponse("MAINTENANCE");
    const { expectedPlayerId, mode, slug } = parsed.data;
    if (disabledModes.includes(mode)) return errorResponse("MODE_DISABLED");
    const user = await getCurrentUser();
    if (expectedPlayerId !== undefined && expectedPlayerId !== (user?.id ?? null)) {
      return errorResponse("PLAYER_CHANGED");
    }
    const outcome = await submitGuess({ mode, slug }, {
      entities: createMongoEntityRepository(),
      gameConfig: createMongoGameConfigRepository(),
      secret: getServerEnv("DAILY_SEED_SECRET"),
      now: new Date(),
    });
    if (!outcome.ok) return errorResponse(outcome.code);
    if (user) await recordGuess(user.id, mode, outcome.response);
    return Response.json({ ...outcome.response, revision } satisfies GuessResponse, { headers: NO_STORE });
  } catch (error) {
    console.error("Guess check failed", error);
    return errorResponse("INTERNAL");
  }
}

/** `undefined` for a body that is too large, unreadable or not JSON; the schema then refuses it. */
async function readJson(request: Request): Promise<unknown> {
  try {
    return JSON.parse((await readLimitedText(request, MAX_BODY_BYTES)) ?? "");
  } catch {
    return undefined;
  }
}

function errorResponse(code: GuessErrorCode): Response {
  const { status, message } = ERRORS[code];
  const body: GuessErrorResponse = { error: { code, message } };
  return Response.json(body, { status, headers: NO_STORE });
}
