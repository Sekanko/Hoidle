import { render, screen } from "@testing-library/react";
import { connection } from "next/server";
import { describe, expect, it, vi } from "vitest";

import { getGuessOptions } from "@/server/services/game-catalog.service";

import BordersPage from "./page";

vi.mock("next/server", () => ({ connection: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/server/auth/current-user", () => ({ getCurrentUser: async () => ({ id: "b" }) }));
vi.mock("@/server/services/game-catalog.service", () => ({
  getGuessOptions: vi.fn().mockResolvedValue([{ slug: "poland", name: "Poland" }]),
}));

describe("BordersPage", () => {
  it("scopes the board to the current account", async () => {
    expect((await BordersPage()).props.playerId).toBe("b");
  });

  it("waits for a request before reading the catalog", async () => {
    render(await BordersPage());

    const connectionOrder = vi.mocked(connection).mock.invocationCallOrder[0];
    expect(vi.mocked(getGuessOptions).mock.invocationCallOrder[0]).toBeGreaterThan(connectionOrder);
  });

  it("renders the borders board", async () => {
    render(await BordersPage());

    expect(screen.getByRole("heading", { name: "Guess the border!" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Country" })).toBeInTheDocument();
  });
});
