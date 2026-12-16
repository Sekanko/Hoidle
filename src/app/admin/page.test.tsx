import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { requireAdmin } from "@/server/auth/current-user";
import { listCountries } from "@/server/db/repositories/admin.repository";
import { createMongoEntityRepository } from "@/server/db/repositories/entity.repository";
import { createMongoGameConfigRepository } from "@/server/db/repositories/game-config.repository";

import { changeColumn, saveCountry } from "./actions";
import AdminPage from "./page";

const { replace, refresh } = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, refresh }) }));
vi.mock("@/server/auth/current-user", () => ({ requireAdmin: vi.fn() }));
vi.mock("@/server/db/repositories/admin.repository", () => ({ listCountries: vi.fn() }));
vi.mock("@/server/db/repositories/game-config.repository", () => ({
  createMongoGameConfigRepository: vi.fn(),
}));
vi.mock("@/server/db/repositories/entity.repository", () => ({ createMongoEntityRepository: vi.fn() }));
vi.mock("./actions", () => ({
  saveCountry: vi.fn(),
  changeColumn: vi.fn(),
  createCountry: vi.fn(),
  deleteCountry: vi.fn(),
}));

const countries = [{ name: "France", slug: "france" }, { name: "Poland", slug: "poland" }];
const findBySlug = vi.fn(async (slug: string) => ({
  ...countries.find((row) => row.slug === slug),
  attributes: { side: "Allies", groups: [], score: 0, coast: false, hidden: "Private", regions: ["North"] },
  media: { s3Key: "private-key" },
}));

function renderPage(country?: string) {
  return AdminPage({ params: Promise.resolve({}), searchParams: Promise.resolve({ country }) }).then(render);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(listCountries).mockResolvedValue(countries);
  vi.mocked(createMongoEntityRepository).mockReturnValue({ findBySlug } as never);
  vi.mocked(createMongoGameConfigRepository).mockReturnValue({
    getAttributes: async () => [
      { key: "side", label: "Side", type: "exact", options: ["Allies", "Axis"], order: 0 },
      { key: "groups", label: "Groups", type: "array", order: 1 },
      { key: "score", label: "Score", type: "number", order: 2 },
      { key: "regions", label: "Regions", type: "array", options: ["North", "South"], order: 3 },
      { key: "coast", label: "Coast", type: "boolean", order: 4 },
    ],
    saveAttributes: vi.fn(),
  });
  vi.mocked(changeColumn).mockResolvedValue({ ok: true, message: "Columns updated." });
});

describe("AdminPage", () => {
  it("checks access before reading any catalog data", async () => {
    vi.mocked(requireAdmin).mockRejectedValueOnce(new Error("NEXT_NOT_FOUND"));
    await expect(renderPage()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(requireAdmin).toHaveBeenCalledOnce();
    expect(listCountries).not.toHaveBeenCalled();
    expect(createMongoGameConfigRepository).not.toHaveBeenCalled();
  });

  it("loads just the selected record and renders typed active values", async () => {
    const user = userEvent.setup();
    await renderPage("poland");
    expect(findBySlug).toHaveBeenCalledExactlyOnceWith("poland");
    expect(screen.getByLabelText("Country name")).toHaveValue("Poland");
    expect(screen.getByLabelText("Side")).toHaveValue("Allies");
    expect(screen.getByLabelText("Groups")).toHaveValue("");
    expect(screen.getByLabelText("Score")).toHaveValue(0);
    expect(screen.getByLabelText("Coast")).toHaveValue("false");
    expect(document.body.innerHTML).not.toMatch(/Private|private-key/);
    expect(screen.getByRole("img", { name: "Current border image" })).toHaveAttribute(
      "src",
      "/api/admin/countries/poland/image",
    );
    expect(screen.getByRole("heading", { name: "Columns" })).toBeInTheDocument();
    await user.type(screen.getByRole("searchbox", { name: "Search countries" }), "pol");
    expect(screen.queryByRole("button", { name: /^France/ })).not.toBeInTheDocument();
    await user.clear(screen.getByRole("searchbox", { name: "Search countries" }));
    await user.click(screen.getByRole("button", { name: /^France/ }));
    expect(replace).toHaveBeenCalledWith("/admin?country=france", { scroll: false });
  });

  it("shows validation errors without resetting a draft or submitting hidden fields", async () => {
    const user = userEvent.setup();
    vi.mocked(saveCountry).mockResolvedValue({ ok: false, message: "Check the value for Groups." });
    await renderPage();
    const groups = screen.getByLabelText("Groups");
    await user.type(groups, "East, East");
    await user.click(screen.getByRole("button", { name: "Save country" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Check the value for Groups.");
    expect(groups).toHaveValue("East, East");
    expect(Object.fromEntries(vi.mocked(saveCountry).mock.calls[0][0])).toEqual({
      name: "France", slug: "france", "value.side": "Allies", "value.groups": "East, East",
      "value.score": "0", "value.coast": "false", "value.regions": "North",
    });
  });

  it("lets admins select multiple configured options without retyping the list", async () => {
    const user = userEvent.setup();
    vi.mocked(saveCountry).mockResolvedValue({ ok: true, message: "Country saved." });
    await renderPage();
    expect(screen.getByRole("checkbox", { name: "North" })).toBeChecked();
    await user.click(screen.getByRole("checkbox", { name: "South" }));
    await user.click(screen.getByRole("button", { name: "Save country" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Country saved.");
    expect(vi.mocked(saveCountry).mock.calls[0][0].get("value.regions")).toBe("North, South");
  });

  it("keeps columns available when no country exists", async () => {
    vi.mocked(listCountries).mockResolvedValue([]);
    await renderPage();
    expect(findBySlug).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Save country" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("New country")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add column" })).toBeEnabled();
  });

  it("adds a typed column and offers options only for text and lists", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Add column" }));
    await user.type(screen.getByLabelText("Key"), "industry");
    await user.type(screen.getByLabelText("Label"), "Industry");
    expect(screen.getByLabelText("Options")).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Type"), "number");
    expect(screen.queryByLabelText("Options")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save column" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Columns updated.");
    expect(Object.fromEntries(vi.mocked(changeColumn).mock.calls[0][0])).toEqual({
      intent: "add", key: "industry", label: "Industry", type: "number",
    });
  });

  it("edits a column without offering a key or type change", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Edit Side" }));
    expect(screen.queryByLabelText("Key")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Type")).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("Options"), ", Other");
    await user.click(screen.getByRole("button", { name: "Save column" }));
    expect(Object.fromEntries(vi.mocked(changeColumn).mock.calls[0][0])).toEqual({
      intent: "edit", key: "side", label: "Side", options: "Allies, Axis, Other",
    });
  });

  it("moves or hides by key and disables moves past the edges", async () => {
    const user = userEvent.setup();
    await renderPage();
    expect(screen.getByRole("button", { name: "Move Side up" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move Coast down" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Move Side down" }));
    await user.click(screen.getByRole("button", { name: "Edit Coast" }));
    await user.click(screen.getByRole("button", { name: "Hide column" }));
    expect(vi.mocked(changeColumn).mock.calls.map(([data]) => Object.fromEntries(data))).toEqual([
      { intent: "down", key: "side" }, { intent: "hide", key: "coast" },
    ]);
  });
});
