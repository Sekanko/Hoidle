import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { CookieConsent } from "./cookie-consent";
import { COOKIE_CONSENT_KEY } from "./consent";

afterEach(() => {
  localStorage.clear();
});

describe("CookieConsent", () => {
  it("asks for the necessary cookies until they are accepted", async () => {
    const user = userEvent.setup();
    render(<CookieConsent />);

    expect(await screen.findByRole("dialog", { name: "Necessary cookies" })).toBeInTheDocument();
    expect(screen.getByText(/only the cookies required to sign you in/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Accept" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(localStorage.getItem(COOKIE_CONSENT_KEY)).toBe("necessary");
    expect(document.cookie).toBe("");
  });

  it("stays closed once the choice is already stored", () => {
    localStorage.setItem(COOKIE_CONSENT_KEY, "necessary");

    render(<CookieConsent />);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
