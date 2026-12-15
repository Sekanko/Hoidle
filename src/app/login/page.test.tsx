import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { getCurrentUser } from "@/server/auth/current-user";

import LoginPage from "./page";

vi.mock("next/navigation", () => ({
  usePathname: () => "/login",
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  }),
}));
vi.mock("@/server/auth/current-user", () => ({ getCurrentUser: vi.fn(async () => null) }));
vi.mock("@/features/auth/actions", () => ({ signInAction: vi.fn() }));

function renderPage(searchParams: Record<string, string | string[]> = {}) {
  return LoginPage({ params: Promise.resolve({}), searchParams: Promise.resolve(searchParams) }).then(render);
}

const redirectInput = () => document.querySelector<HTMLInputElement>('input[name="redirectTo"]');

afterEach(() => {
  vi.clearAllMocks();
});

describe("LoginPage", () => {
  it("offers to sign in and returns to the requested page", async () => {
    await renderPage({ callbackUrl: "/admin/entities" });

    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(redirectInput()?.value).toBe("/admin/entities");
  });

  it("ignores a callback URL pointing at another site", async () => {
    await renderPage({ callbackUrl: "https://evil.example" });

    expect(redirectInput()?.value).toBe("/");
  });

  it("explains a refusal by SekankoAuth", async () => {
    await renderPage({ error: "AccessDenied" });

    expect(screen.getByRole("alert")).toHaveTextContent("Sekanko didn't let you in.");
  });

  it("shows a generic message for other errors without echoing the code", async () => {
    await renderPage({ error: "<script>Configuration" });

    expect(screen.getByRole("alert")).toHaveTextContent("Signing in failed. Please try again.");
    expect(screen.getByRole("alert")).not.toHaveTextContent("script");
  });

  it("sends signed-in users straight to their destination", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({ id: "u", name: null, image: null, isAdmin: false });

    await expect(renderPage({ callbackUrl: "/borders" })).rejects.toThrow("NEXT_REDIRECT /borders");
  });
});
