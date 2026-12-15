import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { requireUser } from "@/server/auth/current-user";
import { listWins } from "@/server/db/repositories/results.repository";

import ProfilePage from "./page";

vi.mock("@/server/auth/current-user", () => ({ requireUser: vi.fn() }));
vi.mock("@/server/db/repositories/results.repository", () => ({ listWins: vi.fn() }));

const player = { id: "p1", name: "Tara", image: null, isAdmin: false };

describe("Profile", () => {
  beforeEach(() => {
    vi.mocked(requireUser).mockResolvedValue(player);
    vi.mocked(listWins).mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("checks the session before reading results", async () => {
    vi.mocked(requireUser).mockRejectedValue(new Error("redirect to login"));
    await expect(ProfilePage()).rejects.toThrow("redirect to login");
    expect(listWins).not.toHaveBeenCalled();
  });

  it("explains an empty history and offers a way to play", async () => {
    render(await ProfilePage());
    expect(screen.getAllByText("0")).toHaveLength(2);
    expect(screen.getByText(/no wins yet/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /play/i })).toHaveAttribute("href", "/");
  });

  it("offers the admin panel even before an administrator's first win", async () => {
    vi.mocked(requireUser).mockResolvedValue({ ...player, isAdmin: true });
    render(await ProfilePage());
    expect(screen.queryByRole("link", { name: "Admin panel" })).toHaveAttribute("href", "/admin");
  });

  it("displays both modes, attempts and streaks at Warsaw midnight", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-15T23:00:00Z"), toFake: ["Date"] });
    vi.mocked(listWins).mockResolvedValue([
      { puzzleDate: "2026-12-14", mode: "classic", attempts: 4 },
      { puzzleDate: "2026-12-14", mode: "borders", attempts: 3 },
      { puzzleDate: "2026-12-13", mode: "borders", attempts: 1 },
    ]);
    render(await ProfilePage());
    expect(listWins).toHaveBeenCalledWith("p1");
    expect(screen.getByText("Current streak").parentElement).toHaveTextContent("0 days");
    expect(screen.getByText("Longest streak").parentElement).toHaveTextContent("2 days");
    expect(screen.getByRole("row", { name: /2026-12-14 Classic 4/ })).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /2026-12-14 Borders 3/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /admin/i })).toBeNull();
  });
});
