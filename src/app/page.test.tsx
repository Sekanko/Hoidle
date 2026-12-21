import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import HomePage from "./page";

describe("HomePage", () => {
  it("lists every game mode in order inside the mode navigation", () => {
    render(<HomePage />);

    const nav = screen.getByRole("navigation", { name: "Game modes" });
    const links = within(nav).getAllByRole("link");

    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/classic",
      "/borders",
    ]);
  });
});
