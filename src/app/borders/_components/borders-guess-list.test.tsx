import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { GuessRow } from "@/features/game/stores/daily-game.store";

import { BordersGuessList } from "./borders-guess-list";

function row(slug: string, name: string, correct = false): GuessRow {
  return { correct, guess: { slug, name, values: {} }, results: {} };
}

const ROWS = [row("poland", "Poland", true), row("chile", "Chile")];

describe("BordersGuessList", () => {
  it("lists guesses in the given order with their outcome", () => {
    render(<BordersGuessList rows={ROWS} animatingSlug={null} onRevealed={vi.fn()} />);

    const items = screen.getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual(["Poland (correct)", "Chile (wrong)"]);
    expect(items[0]).toHaveClass("bg-[rgb(3,126,3)]");
    expect(items[1]).toHaveClass("bg-[rgb(179,0,0)]");
  });

  it("animates only the newest guess and reports when it lands", () => {
    const onRevealed = vi.fn();
    render(<BordersGuessList rows={ROWS} animatingSlug="poland" onRevealed={onRevealed} />);

    const [poland, chile] = screen.getAllByRole("listitem");
    expect(poland).toHaveClass("animate-drop-in");
    expect(chile).not.toHaveClass("animate-drop-in");

    fireEvent.animationEnd(chile);
    expect(onRevealed).not.toHaveBeenCalled();
    fireEvent.animationEnd(poland);
    expect(onRevealed).toHaveBeenCalledOnce();
  });

  it("renders an empty list before the first guess", () => {
    render(<BordersGuessList rows={[]} animatingSlug={null} onRevealed={vi.fn()} />);

    expect(screen.getByRole("list", { name: "Your guesses, newest first" })).toBeEmptyDOMElement();
  });
});
