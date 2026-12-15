import { render, screen } from "@testing-library/react";
import { connection } from "next/server";
import { describe, expect, it, vi } from "vitest";

import { getClassicColumns, getGuessOptions } from "@/server/services/game-catalog.service";

import ClassicPage from "./page";

vi.mock("next/server", () => ({ connection: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/server/auth/current-user", () => ({ getCurrentUser: async () => ({ id: "a" }) }));
vi.mock("@/server/services/game-catalog.service", () => ({
  getClassicColumns: vi.fn().mockResolvedValue([{ key: "stability", label: "Stability", type: "number" }]),
  getGuessOptions: vi.fn().mockResolvedValue([{ slug: "poland", name: "Poland" }]),
}));

describe("ClassicPage", () => {
  it("scopes the board to the current account", async () => {
    expect((await ClassicPage()).props.playerId).toBe("a");
  });

  it("waits for a request before reading the catalog", async () => {
    render(await ClassicPage());

    expect(connection).toHaveBeenCalled();
    const connectionOrder = vi.mocked(connection).mock.invocationCallOrder[0];
    expect(vi.mocked(getClassicColumns).mock.invocationCallOrder[0]).toBeGreaterThan(connectionOrder);
    expect(vi.mocked(getGuessOptions).mock.invocationCallOrder[0]).toBeGreaterThan(connectionOrder);
  });

  it("renders the board with the catalog columns", async () => {
    render(await ClassicPage());

    expect(screen.getByRole("heading", { name: "Classic mode" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Stability" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Country" })).toBeInTheDocument();
  });
});
