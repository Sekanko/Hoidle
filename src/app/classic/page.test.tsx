import { render, screen } from "@testing-library/react";
import { connection } from "next/server";
import { describe, expect, it, vi } from "vitest";

import { getClassicColumns, getGuessOptions } from "@/server/services/game-catalog.service";
import { getCatalogState } from "@/server/db/repositories/catalog-state.repository";

import ClassicPage from "./page";

vi.mock("next/server", () => ({ connection: vi.fn().mockResolvedValue(undefined) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/server/db/repositories/catalog-state.repository", () => ({
  getCatalogState: vi.fn(async () => ({ maintenance: false, revision: 0, disabledModes: [] })),
}));
vi.mock("@/server/auth/current-user", () => ({ getCurrentUser: async () => ({ id: "a" }) }));
vi.mock("@/server/services/game-catalog.service", () => ({
  getClassicColumns: vi.fn().mockResolvedValue([{ key: "stability", label: "Stability", type: "number" }]),
  getGuessOptions: vi.fn().mockResolvedValue([{ slug: "poland", name: "Poland" }]),
}));

describe("ClassicPage", () => {
  it("shows a notice instead of the board when the mode is turned off", async () => {
    vi.mocked(getCatalogState).mockResolvedValueOnce({ maintenance: false, revision: 0, disabledModes: ["classic"] });
    render(await ClassicPage());
    expect(screen.getByRole("heading", { name: "Classic mode is unavailable" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("offers the other mode after a win only while it is available", async () => {
    expect((await ClassicPage()).props.nextMode).toBe("borders");
    vi.mocked(getCatalogState).mockResolvedValueOnce({ maintenance: false, revision: 0, disabledModes: ["borders"] });
    expect((await ClassicPage()).props.nextMode).toBeUndefined();
  });

  it("shows a notice instead of the board during maintenance", async () => {
    vi.mocked(getCatalogState).mockResolvedValueOnce({ maintenance: true, revision: 4, disabledModes: [] });
    render(await ClassicPage());
    expect(screen.getByRole("heading", { name: "Maintenance in progress" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(getGuessOptions).not.toHaveBeenCalled();
  });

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
