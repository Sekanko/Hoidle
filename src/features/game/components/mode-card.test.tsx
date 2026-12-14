import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { GAME_MODES } from "@/shared/game-modes";

import { ModeCard } from "./mode-card";

describe("ModeCard", () => {
  it.each(GAME_MODES)("links %s mode to its own route", (mode) => {
    render(<ModeCard mode={mode} />);

    expect(screen.getByRole("link")).toHaveAttribute("href", `/${mode}`);
  });

  it("uses the mode image as the accessible link name", () => {
    render(<ModeCard mode="classic" />);

    const link = screen.getByRole("link", { name: "Classic mode" });
    expect(link).toContainElement(screen.getByRole("img", { name: "Classic mode" }));
  });

  it("appends a custom className to the link", () => {
    render(<ModeCard mode="borders" className="w-40" />);

    expect(screen.getByRole("link")).toHaveClass("block", "w-40");
  });
});
