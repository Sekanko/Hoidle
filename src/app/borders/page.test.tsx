import { render, screen } from "@testing-library/react";
import { connection } from "next/server";
import { describe, expect, it, vi } from "vitest";

import { getGuessOptions } from "@/server/services/game-catalog.service";
import { getCatalogState } from "@/server/db/repositories/catalog-state.repository";

import BordersPage from "./page";

vi.mock("next/server", () => ({ connection: vi.fn().mockResolvedValue(undefined) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/server/db/repositories/catalog-state.repository", () => ({
  getCatalogState: vi.fn(async () => ({ maintenance: false, revision: 0, disabledModes: [] })),
}));
vi.mock("@/server/auth/current-user", () => ({ getCurrentUser: async () => ({ id: "b" }) }));
vi.mock("@/server/services/game-catalog.service", () => ({
  getGuessOptions: vi.fn().mockResolvedValue([{ slug: "poland", name: "Poland" }]),
}));

describe("BordersPage", () => {
  it("shows a notice instead of the board when the mode is turned off", async () => {
    vi.mocked(getCatalogState).mockResolvedValueOnce({ maintenance: false, revision: 0, disabledModes: ["borders"] });
    render(await BordersPage());
    expect(screen.getByRole("heading", { name: "Borders mode is unavailable" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("offers the other mode after a win only while it is available", async () => {
    expect((await BordersPage()).props.nextMode).toBe("classic");
    vi.mocked(getCatalogState).mockResolvedValueOnce({ maintenance: false, revision: 0, disabledModes: ["classic"] });
    expect((await BordersPage()).props.nextMode).toBeUndefined();
  });

  it("shows a notice instead of the board during maintenance", async () => {
    vi.mocked(getCatalogState).mockResolvedValueOnce({ maintenance: true, revision: 4, disabledModes: [] });
    render(await BordersPage());
    expect(screen.getByRole("heading", { name: "Maintenance in progress" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(getGuessOptions).not.toHaveBeenCalled();
  });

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
