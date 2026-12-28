import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { requireAdmin } from "@/server/auth/current-user";
import { listCountries } from "@/server/db/repositories/admin.repository";
import { getCatalogState } from "@/server/db/repositories/catalog-state.repository";
import { createMongoEntityRepository } from "@/server/db/repositories/entity.repository";
import { createMongoGameConfigRepository } from "@/server/db/repositories/game-config.repository";

import { changeColumn, changeMaintenance, changeModeAvailability, saveColumnValues, saveCountry } from "./actions";
import AdminPage from "./page";

const { replace, refresh } = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, refresh }) }));
vi.mock("@/server/auth/current-user", () => ({ requireAdmin: vi.fn() }));
vi.mock("@/server/db/repositories/admin.repository", () => ({
  listCountries: vi.fn(),
}));
vi.mock("@/server/db/repositories/game-config.repository", () => ({
  createMongoGameConfigRepository: vi.fn(),
}));
vi.mock("@/server/db/repositories/entity.repository", () => ({ createMongoEntityRepository: vi.fn() }));
vi.mock("@/server/db/repositories/catalog-state.repository", () => ({ getCatalogState: vi.fn() }));
vi.mock("./actions", () => ({
  saveCountry: vi.fn(),
  changeColumn: vi.fn(),
  createCountry: vi.fn(),
  deleteCountry: vi.fn(),
  changeMaintenance: vi.fn(),
  changeModeAvailability: vi.fn(),
  saveColumnValues: vi.fn(),
}));

const complete = { side: "Allies", groups: [], score: 0, coast: false, regions: ["North"] };
const countries = [
  { name: "France", slug: "france", attributes: complete },
  { name: "Poland", slug: "poland", attributes: complete },
];
const findBySlug = vi.fn(async (slug: string) => ({
  ...countries.find((row) => row.slug === slug),
  attributes: { side: "Allies", groups: [], score: 0, coast: false, hidden: "Private", regions: ["North"] },
  media: { s3Key: "private-key" },
}));

function renderPage(country?: string, column?: string) {
  return AdminPage({ params: Promise.resolve({}), searchParams: Promise.resolve({ country, column }) }).then(render);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getCatalogState).mockResolvedValue({ maintenance: true, revision: 0, disabledModes: [] });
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

afterEach(() => vi.unstubAllGlobals());

describe("AdminPage", () => {
  it("is read-only until maintenance starts", async () => {
    const user = userEvent.setup();
    vi.mocked(getCatalogState).mockResolvedValue({ maintenance: false, revision: 0, disabledModes: [] });
    vi.mocked(changeMaintenance).mockResolvedValue({ ok: true, message: "Maintenance started." });
    await renderPage();
    for (const name of ["Save country", "Save border image", "Add country", "Add column"]) {
      expect(screen.getByRole("button", { name })).toBeDisabled();
    }
    expect(screen.getByRole("button", { name: /^Poland/ })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Start maintenance" }));
    expect(changeMaintenance).toHaveBeenCalledWith(true);
    expect(refresh).toHaveBeenCalled();
  });

  it("turns modes on and off without maintenance", async () => {
    const user = userEvent.setup();
    vi.mocked(getCatalogState).mockResolvedValue({ maintenance: false, revision: 0, disabledModes: ["borders"] });
    vi.mocked(changeModeAvailability).mockResolvedValue({ ok: true, message: "Mode updated." });
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Turn Classic off" }));
    await user.click(screen.getByRole("button", { name: "Turn Borders on" }));
    expect(vi.mocked(changeModeAvailability).mock.calls).toEqual([["classic", false], ["borders", true]]);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("explains why maintenance cannot end", async () => {
    vi.mocked(changeMaintenance).mockResolvedValue({ ok: false, message: "Fill in the missing values first." });
    await renderPage();
    await userEvent.click(screen.getByRole("button", { name: "End maintenance" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Fill in the missing values first.");
  });

  it.each([
    { status: 200, body: { ok: true, message: "Border image saved." }, role: "status" },
    { status: 400, body: { ok: false, message: "That file is not a usable image." }, role: "alert" },
  ])("reports the real upload result for HTTP $status", async ({ status, body, role }) => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(body, { status })));
    await renderPage();
    await user.upload(screen.getByLabelText("Replace image"), new File(["x"], "a.png", { type: "image/png" }));
    // jsdom does not count a mocked file list as a filled required field.
    fireEvent.submit(screen.getByRole("button", { name: "Save border image" }).closest("form")!);
    expect(await screen.findByRole(role)).toHaveTextContent(body.message);
  });

  describe("with values that are not set", () => {
    beforeEach(() => {
      vi.mocked(listCountries).mockResolvedValue([
        { ...countries[0], attributes: { ...complete, score: 7 } },
        { ...countries[1], attributes: { ...complete, score: undefined, groups: undefined } },
        { name: "Spain", slug: "spain", attributes: { ...complete, score: "—" } },
      ]);
    });

    it("marks them in the list and filters by any or one column", async () => {
      const user = userEvent.setup();
      await renderPage();
      const names = () => within(screen.getByRole("list", { name: "Countries" }))
        .getAllByRole("button").map((row) => row.textContent);
      expect(names()).toEqual(["Francefrance", "PolandpolandNot set: Groups, Score", "SpainspainNot set: Score"]);
      expect(screen.getByText("Not set in 2 of 3")).toBeInTheDocument();
      const filter = screen.getByLabelText("Filter countries");
      await user.selectOptions(filter, "Any value not set (2)");
      expect(names()).toHaveLength(2);
      await user.selectOptions(filter, "Groups not set (1)");
      expect(names()).toEqual(["PolandpolandNot set: Groups, Score"]);
    });

    it("saves only edited countries of a column", async () => {
      const user = userEvent.setup();
      vi.mocked(saveColumnValues).mockResolvedValue({ ok: true, message: "Values saved." });
      await renderPage(undefined, "score");
      expect(screen.getByRole("button", { name: "Save values" })).toBeDisabled();
      await user.click(screen.getByLabelText("Show only countries without a value"));
      expect(screen.queryByLabelText("France")).not.toBeInTheDocument();
      await user.type(screen.getByLabelText("Poland"), "3");
      await user.click(screen.getByRole("button", { name: "Save values" }));
      expect(await screen.findByRole("status")).toHaveTextContent("Values saved.");
      expect(Object.fromEntries(vi.mocked(saveColumnValues).mock.calls[0][0])).toEqual({
        key: "score", "value.poland": "3",
      });
    });

    it("sets a starting value for the countries without one at any time", async () => {
      const user = userEvent.setup();
      await renderPage(undefined, "score");
      await user.type(screen.getByLabelText("Starting value"), "5");
      await user.click(screen.getByRole("button", { name: "Set for 2 without a value" }));
      expect(Object.fromEntries(vi.mocked(changeColumn).mock.calls[0][0])).toEqual({
        intent: "fill", key: "score", fill: "5",
      });
    });

    it("offers a starting value while editing a column with gaps", async () => {
      const user = userEvent.setup();
      await renderPage();
      await user.click(screen.getByRole("button", { name: "Edit Side" }));
      expect(screen.getByText("Every country has a value for this column.")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Cancel" }));
      await user.click(screen.getByRole("button", { name: "Edit Score" }));
      await user.click(screen.getByLabelText("Set a starting value for 2 without a value"));
      await user.type(screen.getByLabelText("Starting value"), "5");
      await user.click(screen.getByRole("button", { name: "Save column" }));
      expect(Object.fromEntries(vi.mocked(changeColumn).mock.calls[0][0])).toEqual({
        intent: "edit", key: "score", label: "Score", fill: "5",
      });
    });

    it("tells an unset list apart from an empty one", async () => {
      const user = userEvent.setup();
      vi.mocked(saveColumnValues).mockResolvedValue({ ok: true, message: "Values saved." });
      await renderPage(undefined, "groups");
      await user.click(screen.getByRole("button", { name: "Set Poland to none" }));
      await user.click(screen.getByRole("button", { name: "Save values" }));
      expect(Object.fromEntries(vi.mocked(saveColumnValues).mock.calls[0][0])).toEqual({
        key: "groups", "value.poland": "",
      });
    });

    it("saves a country without inventing its unset values", async () => {
      const user = userEvent.setup();
      vi.mocked(saveCountry).mockResolvedValue({ ok: true, message: "Country saved." });
      findBySlug.mockResolvedValueOnce({ ...countries[1], attributes: { side: "Axis" }, media: null } as never);
      await renderPage("poland");
      await user.selectOptions(screen.getByLabelText("Coast"), "Yes");
      await user.click(screen.getByRole("button", { name: "Set Regions to none" }));
      await user.click(screen.getByRole("button", { name: "Save country" }));
      expect(Object.fromEntries(vi.mocked(saveCountry).mock.calls[0][0])).toEqual({
        name: "Poland", slug: "poland", "value.side": "Axis", "unset.groups": "1",
        "unset.score": "1", "value.regions": "", "value.coast": "true",
      });
    });
  });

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

  it("offers an optional starting value for a new column", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Add column" }));
    await user.type(screen.getByLabelText("Key"), "navy");
    await user.type(screen.getByLabelText("Label"), "Navy");
    await user.click(screen.getByLabelText("Set a starting value for all countries"));
    await user.type(screen.getByLabelText("Starting value"), "Small");
    await user.click(screen.getByRole("button", { name: "Save column" }));
    expect(vi.mocked(changeColumn).mock.calls[0][0].get("fill")).toBe("Small");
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

  it("moves or deletes by key, asking before a delete, and disables moves past the edges", async () => {
    const user = userEvent.setup();
    await renderPage();
    expect(screen.getByRole("button", { name: "Move Side up" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move Coast down" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Move Side down" }));
    await screen.findByRole("status"); // The buttons stay disabled until the move is saved.
    await user.click(screen.getByRole("button", { name: "Edit Coast" }));
    await user.click(screen.getByRole("button", { name: "Delete column" }));
    expect(changeColumn).toHaveBeenCalledOnce();
    expect(screen.getByRole("alert")).toHaveTextContent("Delete Coast and its values in 2 countries?");
    await user.click(screen.getByRole("button", { name: "Confirm delete" }));
    expect(vi.mocked(changeColumn).mock.calls.map(([data]) => Object.fromEntries(data))).toEqual([
      { intent: "down", key: "side" }, { intent: "delete", key: "coast" },
    ]);
  });
});
