import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { ClassicRow } from "@/features/game/stores/classic-game.store";
import type { ClassicColumn } from "@/shared/guess.schema";

import { ClassicResultsTable } from "./classic-results-table";

const COLUMNS: ClassicColumn[] = [
  { key: "continents", label: "Continents", type: "array" },
  { key: "stability", label: "Stability", type: "number" },
  { key: "accessToTheSea", label: "Access To The Sea", type: "boolean" },
];

const POLAND: ClassicRow = {
  correct: false,
  guess: {
    slug: "poland",
    name: "Poland",
    values: { continents: ["Europe"], stability: 50, accessToTheSea: true },
  },
  results: { continents: "partial", stability: "higher", accessToTheSea: "exact" },
};

const GERMANY: ClassicRow = {
  correct: false,
  guess: { slug: "german-reich", name: "German Reich", values: { stability: 81 } },
  results: { stability: "lower" },
};

function renderTable(props: Partial<Parameters<typeof ClassicResultsTable>[0]> = {}) {
  const onRevealed = vi.fn();
  render(
    <ClassicResultsTable
      columns={COLUMNS}
      rows={[POLAND]}
      animatingSlug={null}
      onRevealed={onRevealed}
      {...props}
    />,
  );
  return { onRevealed };
}

const cellsOf = (name: string) => within(screen.getByRole("row", { name })).getAllByRole("cell");

describe("ClassicResultsTable", () => {
  it("renders a header per configured column in order", () => {
    renderTable({ rows: [] });

    expect(screen.getAllByRole("columnheader").map((th) => th.textContent)).toEqual([
      "Continents",
      "Stability",
      "Access To The Sea",
    ]);
  });

  it("shows formatted guess values with their comparison results", () => {
    renderTable();

    const [continents, stability, sea] = cellsOf("Poland");
    expect(continents).toHaveTextContent("Europe(partially correct)");
    expect(continents).toHaveAttribute("data-result", "partial");
    expect(stability).toHaveTextContent("50▲(wrong, the answer is higher)");
    expect(sea).toHaveTextContent("Yes(correct)");
    expect(sea).toHaveClass("bg-[rgb(38,144,38)]");
  });

  it("points the arrow down when the answer is lower", () => {
    renderTable({ rows: [GERMANY] });

    const arrow = within(cellsOf("German Reich")[1]).getByText("▲");
    expect(arrow).toHaveClass("rotate-180");
  });

  it("renders a neutral cell for columns the guess has no result for", () => {
    renderTable({ rows: [GERMANY] });

    const continents = cellsOf("German Reich")[0];
    expect(continents).toHaveAttribute("data-result", "unknown");
    expect(continents).toHaveTextContent("—");
  });

  it("keeps rows in the given order", () => {
    renderTable({ rows: [GERMANY, POLAND] });

    const bodyRows = screen.getAllByRole("row").slice(1);
    expect(bodyRows.map((row) => row.getAttribute("aria-label"))).toEqual(["German Reich", "Poland"]);
  });

  it("staggers the drop-in animation only on the animating row", () => {
    renderTable({ rows: [GERMANY, POLAND], animatingSlug: "poland" });

    const polandCells = cellsOf("Poland");
    expect(polandCells.map((cell) => cell.style.getPropertyValue("--drop-delay"))).toEqual([
      "0ms",
      "200ms",
      "400ms",
    ]);
    polandCells.forEach((cell) => expect(cell).toHaveClass("animate-drop-in"));
    cellsOf("German Reich").forEach((cell) => expect(cell).not.toHaveClass("animate-drop-in"));
  });

  it("reports the reveal when the last animated cell finishes", () => {
    const { onRevealed } = renderTable({ animatingSlug: "poland" });
    const cells = cellsOf("Poland");

    fireEvent.animationEnd(cells[0]);
    expect(onRevealed).not.toHaveBeenCalled();

    fireEvent.animationEnd(cells[2]);
    expect(onRevealed).toHaveBeenCalledOnce();
  });
});
