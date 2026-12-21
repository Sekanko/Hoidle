import type { GuessErrorResponse, GuessRequest, GuessResponse } from "@/shared/guess.schema";

export type PostGuessResult =
  | { ok: true; response: GuessResponse }
  | { ok: false; message: string };

export const GUESS_FAILED_MESSAGE = "Couldn't check your guess. Please try again.";

export async function postGuess(
  request: GuessRequest,
  fetchImpl: typeof fetch = fetch,
): Promise<PostGuessResult> {
  try {
    const response = await fetchImpl("/api/game/guess", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
    const body: unknown = await response.json().catch(() => null);

    if (response.ok && body) return { ok: true, response: body as GuessResponse };
    const message = (body as Partial<GuessErrorResponse> | null)?.error?.message;
    return { ok: false, message: message ?? GUESS_FAILED_MESSAGE };
  } catch {
    return { ok: false, message: GUESS_FAILED_MESSAGE };
  }
}
