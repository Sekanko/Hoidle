import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { getCurrentUser } from "@/server/auth/current-user";

import { UserMenu } from "./user-menu";

vi.mock("next/navigation", () => ({
  usePathname: () => "/classic",
  unstable_rethrow: (error: unknown) => {
    if (error instanceof Error && error.message === "NEXT_INTERNAL") throw error;
  },
}));
vi.mock("@/server/auth/current-user", () => ({ getCurrentUser: vi.fn() }));
vi.mock("../actions", () => ({ signInAction: vi.fn(), signOutAction: vi.fn() }));

afterEach(() => {
  vi.clearAllMocks();
});

describe("UserMenu", () => {
  it("offers guests to sign in and come back to the current page", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(null);

    render(await UserMenu());

    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(document.querySelector<HTMLInputElement>('input[name="redirectTo"]')?.value).toBe("/classic");
  });

  it("shows the signed-in user with a way to sign out", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      id: "user-1",
      name: "Sekanko",
      image: "https://cdn.discordapp.com/avatars/1/a.png",
      isAdmin: false,
    });

    const { container } = render(await UserMenu());

    expect(screen.getByRole("link", { name: "Sekanko" })).toHaveAttribute("href", "/profile");
    const signOut = screen.getByRole("button", { name: "Sign out" });
    expect(signOut).toHaveClass("text-white", "hover:text-red-500");
    expect(screen.queryByText("Sign out")).not.toBeInTheDocument();
    expect(container.querySelector("img")).toHaveAttribute("src", "https://cdn.discordapp.com/avatars/1/a.png");
  });

  it("falls back to a generic name and no avatar", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({ id: "user-1", name: null, image: null, isAdmin: false });

    const { container } = render(await UserMenu());

    expect(screen.getByText("Player")).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });

  it("renders nothing instead of breaking the page when the session cannot be read", async () => {
    vi.mocked(getCurrentUser).mockRejectedValue(new Error("Mongo is down"));
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await UserMenu()).toBeNull();
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("lets Next.js handle its own control-flow errors, such as the end of prerendering", async () => {
    vi.mocked(getCurrentUser).mockRejectedValue(new Error("NEXT_INTERNAL"));

    await expect(UserMenu()).rejects.toThrow("NEXT_INTERNAL");
  });
});
