import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { postGuess } from "@/features/game/post-guess";
import {
  storageKeyFor,
  initialDailyGameState,
  useClassicGameStore,
} from "@/features/game/stores/daily-game.store";
import type { ClassicColumn, GuessOption, GuessResponse } from "@/shared/guess.schema";

import { ClassicGame } from "./classic-game";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/features/game/post-guess", () => ({ postGuess: vi.fn() }));

const TODAY = "2026-12-14";
const COLUMNS: ClassicColumn[] = [
  { key: "ideology", label: "Ideology", type: "exact" },
  { key: "stability", label: "Stability", type: "number" },
];
const OPTIONS: GuessOption[] = [
  { slug: "german-reich", name: "German Reich" },
  { slug: "poland", name: "Poland" },
];

function guessResponse(slug: string, name: string, correct = false): GuessResponse {
  return {
    revision: 0,
    puzzleDate: TODAY,
    correct,
    guess: { slug, name, values: { ideology: "Fascist", stability: 81 } },
    results: correct
      ? { ideology: "exact", stability: "exact" }
      : { ideology: "miss", stability: "lower" },
  };
}

function saveProgress(puzzleDate: string, responses: GuessResponse[]) {
  const rows = responses.map(({ correct, guess, results }) => ({ correct, guess, results }));
  localStorage.setItem(storageKeyFor("classic"), JSON.stringify({ state: { puzzleDate, rows }, version: 1 }));
}

async function renderGame() {
  render(<ClassicGame columns={COLUMNS} options={OPTIONS} nextMode="borders" />);
  const input = screen.getByRole("combobox", { name: "Country" });
  await act(async () => {});
  return { input, user: userEvent.setup() };
}

function finishAnimation(rowName: string) {
  const cells = within(screen.getByRole("row", { name: rowName })).getAllByRole("cell");
  fireEvent.animationEnd(cells[cells.length - 1]);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-14T12:00:00+01:00"));
  localStorage.clear();
  useClassicGameStore.setState(initialDailyGameState);
});

afterEach(() => {
  vi.useRealTimers();
  vi.mocked(postGuess).mockReset();
});

describe("ClassicGame", () => {
  it("still reveals guesses and wins when all columns are hidden", async () => {
    vi.mocked(postGuess).mockResolvedValue({ ok: true, response: guessResponse("poland", "Poland", true) });
    render(<ClassicGame columns={[]} options={OPTIONS} />);
    await act(async () => {});
    await userEvent.setup().type(screen.getByRole("combobox"), "pol{Enter}");
    const guess = screen.getByRole("listitem");
    expect(guess).toHaveTextContent("Poland (correct)");
    fireEvent.animationEnd(guess);
    expect(screen.getByRole("heading", { name: "You win!" })).toBeInTheDocument();
  });

  it("renders the column headers and an empty board", async () => {
    await renderGame();

    expect(screen.getAllByRole("columnheader").map((th) => th.textContent)).toEqual([
      "Ideology",
      "Stability",
    ]);
    expect(screen.getAllByRole("row")).toHaveLength(1);
  });

  it("sends the guess to the BFF and shows the result row", async () => {
    vi.mocked(postGuess).mockResolvedValue({ ok: true, response: guessResponse("german-reich", "German Reich") });
    const { input, user } = await renderGame();

    await user.type(input, "germ{Enter}");

    expect(postGuess).toHaveBeenCalledWith({ mode: "classic", slug: "german-reich", expectedPlayerId: null });
    const row = await screen.findByRole("row", { name: "German Reich" });
    expect(within(row).getAllByRole("cell").map((cell) => cell.dataset.result)).toEqual(["miss", "lower"]);
  });

  it("does not suggest a country that was already guessed", async () => {
    vi.mocked(postGuess).mockResolvedValue({ ok: true, response: guessResponse("german-reich", "German Reich") });
    const { input, user } = await renderGame();

    await user.type(input, "germ{Enter}");
    await screen.findByRole("row", { name: "German Reich" });
    await user.type(input, "germ");

    expect(screen.getByRole("option")).toHaveTextContent("There's no such country");
  });

  it("shows the server message when a guess is rejected", async () => {
    vi.mocked(postGuess).mockResolvedValue({ ok: false, message: "Today's puzzle is not available yet." });
    const { input, user } = await renderGame();

    await user.type(input, "pol{Enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent("Today's puzzle is not available yet.");
    expect(screen.getAllByRole("row")).toHaveLength(1);
  });

  it("shows the win banner after the winning row lands and locks the form", async () => {
    vi.mocked(postGuess).mockResolvedValue({ ok: true, response: guessResponse("poland", "Poland", true) });
    const { input, user } = await renderGame();

    await user.type(input, "pol{Enter}");
    await screen.findByRole("row", { name: "Poland" });

    expect(input).toBeDisabled();
    expect(screen.queryByRole("heading", { name: "You win!" })).not.toBeInTheDocument();

    act(() => finishAnimation("Poland"));

    expect(screen.getByRole("heading", { name: "You win!" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Borders mode" })).toHaveAttribute("href", "/borders");
  });

  it("restores today's progress from localStorage", async () => {
    saveProgress(TODAY, [guessResponse("german-reich", "German Reich"), guessResponse("poland", "Poland", true)]);

    const { input } = await renderGame();

    expect(screen.getByRole("row", { name: "German Reich" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "You win!" })).toBeInTheDocument();
    expect(input).toBeDisabled();
  });

  it("discards progress saved on a previous puzzle day", async () => {
    saveProgress("2026-12-13", [guessResponse("poland", "Poland", true)]);

    const { input } = await renderGame();

    expect(input).toBeEnabled();
    expect(screen.queryByRole("row", { name: "Poland" })).not.toBeInTheDocument();
    expect(useClassicGameStore.getState().puzzleDate).toBe(TODAY);
  });

  it("resets the board when the tab becomes visible on a new puzzle day", async () => {
    saveProgress(TODAY, [guessResponse("poland", "Poland")]);
    await renderGame();
    expect(screen.getByRole("row", { name: "Poland" })).toBeInTheDocument();

    vi.setSystemTime(new Date("2026-12-15T00:00:05+01:00"));
    act(() => document.dispatchEvent(new Event("visibilitychange")));

    expect(screen.queryByRole("row", { name: "Poland" })).not.toBeInTheDocument();
  });

  it("starts a fresh board and reloads the columns when the catalog was edited meanwhile", async () => {
    saveProgress(TODAY, [guessResponse("poland", "Poland")]);
    const { input, user } = await renderGame();
    vi.mocked(postGuess).mockResolvedValue({
      ok: true, response: { ...guessResponse("german-reich", "German Reich"), revision: 1 },
    });
    await user.type(input, "german{Enter}");
    expect(await screen.findByRole("row", { name: "German Reich" })).toBeInTheDocument();
    expect(screen.queryByRole("row", { name: "Poland" })).not.toBeInTheDocument();
    expect(refresh).toHaveBeenCalledOnce();
  });
});
