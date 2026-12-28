import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { postGuess } from "@/features/game/post-guess";
import {
  initialDailyGameState,
  storageKeyFor,
  useBordersGameStore,
} from "@/features/game/stores/daily-game.store";
import type { GuessOption, GuessResponse } from "@/shared/guess.schema";

import { BordersGame } from "./borders-game";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/features/game/post-guess", () => ({ postGuess: vi.fn() }));

const TODAY = "2026-12-15";
const OPTIONS: GuessOption[] = [
  { slug: "chile", name: "Chile" },
  { slug: "poland", name: "Poland" },
];

function guessResponse(slug: string, name: string, correct = false): GuessResponse {
  return { revision: 0, puzzleDate: TODAY, correct, guess: { slug, name, values: {} }, results: {} };
}

function saveProgress(puzzleDate: string, responses: GuessResponse[]) {
  const rows = responses.map(({ correct, guess, results }) => ({ correct, guess, results }));
  localStorage.setItem(storageKeyFor("borders"), JSON.stringify({ state: { puzzleDate, rows }, version: 1 }));
}

async function renderGame() {
  render(<BordersGame options={OPTIONS} nextMode="classic" />);
  await act(async () => {});
  return { input: screen.getByRole("combobox", { name: "Country" }), user: userEvent.setup() };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-15T12:00:00+01:00"));
  localStorage.clear();
  useBordersGameStore.setState(initialDailyGameState);
});

afterEach(() => {
  vi.useRealTimers();
  vi.mocked(postGuess).mockReset();
});

describe("BordersGame", () => {
  it("shows today's clue through the BFF proxy without naming the country", async () => {
    await renderGame();

    const clue = screen.getByRole("img", { name: "Outline of today's country" });
    expect(clue).toHaveAttribute("src", `/api/game/clue-image?mode=borders&day=${TODAY}`);
    expect(screen.getByRole("heading", { name: "Guess the border!" })).toBeInTheDocument();
  });

  it("explains when the clue cannot be loaded", async () => {
    await renderGame();

    fireEvent.error(screen.getByRole("img", { name: "Outline of today's country" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load today's border.");
  });

  it("sends borders guesses and lists them newest first", async () => {
    vi.mocked(postGuess)
      .mockResolvedValueOnce({ ok: true, response: guessResponse("chile", "Chile") })
      .mockResolvedValueOnce({ ok: true, response: guessResponse("poland", "Poland") });
    const { input, user } = await renderGame();

    await user.type(input, "chi{Enter}");
    await screen.findByText("Chile");
    await user.type(input, "pol{Enter}");
    await screen.findByText("Poland");

    expect(postGuess).toHaveBeenNthCalledWith(1, { mode: "borders", slug: "chile", expectedPlayerId: null });
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Poland (wrong)",
      "Chile (wrong)",
    ]);
  });

  it("shows the win banner pointing at classic after the correct guess lands", async () => {
    vi.mocked(postGuess).mockResolvedValue({ ok: true, response: guessResponse("poland", "Poland", true) });
    const { input, user } = await renderGame();

    await user.type(input, "pol{Enter}");
    const item = await screen.findByRole("listitem");
    expect(input).toBeDisabled();
    expect(screen.queryByRole("heading", { name: "You win!" })).not.toBeInTheDocument();

    act(() => fireEvent.animationEnd(item));

    expect(screen.getByRole("heading", { name: "You win!" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Classic mode" })).toHaveAttribute("href", "/classic");
  });

  it("shows the server message when a guess is rejected", async () => {
    vi.mocked(postGuess).mockResolvedValue({ ok: false, message: "Today's puzzle is not available yet." });
    const { input, user } = await renderGame();

    await user.type(input, "pol{Enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent("Today's puzzle is not available yet.");
  });

  it("restores today's guesses", async () => {
    saveProgress(TODAY, [guessResponse("chile", "Chile")]);

    await renderGame();

    expect(screen.getByText("Chile")).toBeInTheDocument();
  });

  it("discards guesses saved on a previous puzzle day", async () => {
    saveProgress("2026-12-14", [guessResponse("poland", "Poland", true)]);

    const { input } = await renderGame();

    expect(input).toBeEnabled();
    expect(screen.queryByText("Poland")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "You win!" })).not.toBeInTheDocument();
  });

  it("does not share progress with classic", async () => {
    localStorage.setItem(
      storageKeyFor("classic"),
      JSON.stringify({ state: { puzzleDate: TODAY, rows: [{ correct: true, guess: { slug: "poland", name: "Poland", values: {} }, results: {} }] }, version: 1 }),
    );

    const { input } = await renderGame();

    expect(input).toBeEnabled();
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
  });
});
