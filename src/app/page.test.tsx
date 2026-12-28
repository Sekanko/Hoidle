import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { getCatalogState } from "@/server/db/repositories/catalog-state.repository";

import { CurrentModeList } from "./_components/mode-list";

vi.mock("next/server", () => ({ connection: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/server/db/repositories/catalog-state.repository", () => ({
  getCatalogState: vi.fn(async () => ({ maintenance: false, revision: 0, disabledModes: [] })),
}));

const hrefs = () => screen.getAllByRole("link").map((link) => link.getAttribute("href"));

describe("home page modes", () => {
  it("lists every game mode in order", async () => {
    render(await CurrentModeList());
    expect(hrefs()).toEqual(["/classic", "/borders"]);
  });

  it("shows a mode that is turned off without a link", async () => {
    vi.mocked(getCatalogState).mockResolvedValueOnce({ maintenance: false, revision: 0, disabledModes: ["borders"] });
    render(await CurrentModeList());
    expect(hrefs()).toEqual(["/classic"]);
    const [, borders] = screen.getAllByRole("listitem");
    expect(within(borders).getByText("Unavailable")).toBeInTheDocument();
  });

  it("still lists the modes when the database is down", async () => {
    vi.mocked(getCatalogState).mockRejectedValueOnce(new Error("db down"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    render(await CurrentModeList());
    expect(hrefs()).toHaveLength(2);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});
