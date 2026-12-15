import { render, screen } from "@testing-library/react";
import { usePathname } from "next/navigation";
import { describe, expect, it, vi } from "vitest";

import { SignInForm } from "./sign-in-form";

vi.mock("next/navigation", () => ({ usePathname: vi.fn(() => "/borders") }));
vi.mock("../actions", () => ({ signInAction: vi.fn() }));

const redirectInput = () => document.querySelector<HTMLInputElement>('input[name="redirectTo"]');

describe("SignInForm", () => {
  it("returns to the current page by default", () => {
    render(<SignInForm />);

    expect(screen.getByRole("button", { name: "Sign in" })).toHaveAttribute("type", "submit");
    expect(redirectInput()?.value).toBe("/borders");
  });

  it("returns to an explicit destination", () => {
    render(<SignInForm redirectTo="/admin" />);

    expect(redirectInput()?.value).toBe("/admin");
  });

  it("hides the header form on the login page, which has its own", () => {
    vi.mocked(usePathname).mockReturnValue("/login");

    const { container } = render(<SignInForm />);

    expect(container).toBeEmptyDOMElement();
  });

  it("still renders the login page's own form", () => {
    vi.mocked(usePathname).mockReturnValue("/login");

    render(<SignInForm redirectTo="/" />);

    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
  });
});
