import { describe, expect, it, vi } from "vitest";

import type { GuessResponse } from "@/shared/guess.schema";

import { GUESS_FAILED_MESSAGE, postGuess } from "./post-guess";

const RESPONSE: GuessResponse = {
  revision: 0,
  puzzleDate: "2026-12-14",
  correct: false,
  guess: { slug: "poland", name: "Poland", values: { stability: 50 } },
  results: { stability: "higher" },
};

function fetchReturning(body: unknown, status = 200) {
  return vi.fn<typeof fetch>().mockResolvedValue(
    new Response(typeof body === "string" ? body : JSON.stringify(body), { status }),
  );
}

describe("postGuess", () => {
  it("posts the guess as JSON to the BFF endpoint", async () => {
    const fetchImpl = fetchReturning(RESPONSE);

    await postGuess({ mode: "classic", slug: "poland" }, fetchImpl);

    expect(fetchImpl).toHaveBeenCalledWith("/api/game/guess", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "classic", slug: "poland" }),
    });
  });

  it("returns the comparison on success", async () => {
    const result = await postGuess({ mode: "classic", slug: "poland" }, fetchReturning(RESPONSE));

    expect(result).toEqual({ ok: true, response: RESPONSE });
  });

  it("surfaces the server error message", async () => {
    const body = { error: { code: "UNKNOWN_ENTITY", message: "There is no such country to guess." } };

    const result = await postGuess({ mode: "classic", slug: "atlantis" }, fetchReturning(body, 422));

    expect(result).toEqual({ ok: false, message: "There is no such country to guess." });
  });

  it("falls back to a generic message when the error body is not JSON", async () => {
    const result = await postGuess(
      { mode: "classic", slug: "poland" },
      fetchReturning("<html>Bad gateway</html>", 502),
    );

    expect(result).toEqual({ ok: false, message: GUESS_FAILED_MESSAGE });
  });

  it("falls back to a generic message when the network fails", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("Failed to fetch"));

    const result = await postGuess({ mode: "classic", slug: "poland" }, fetchImpl);

    expect(result).toEqual({ ok: false, message: GUESS_FAILED_MESSAGE });
  });
});
