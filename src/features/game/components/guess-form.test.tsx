import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { GuessOption } from "@/shared/guess.schema";

import { GuessForm } from "./guess-form";

const OPTIONS: GuessOption[] = [
  { slug: "poland", name: "Poland" },
  { slug: "portugal", name: "Portugal" },
  { slug: "united-kingdom", name: "United Kingdom" },
];

function setup(props: Partial<Parameters<typeof GuessForm>[0]> = {}) {
  const onGuess = vi.fn();
  render(<GuessForm options={OPTIONS} excludedSlugs={new Set()} onGuess={onGuess} {...props} />);
  return { onGuess, user: userEvent.setup(), input: screen.getByRole("combobox", { name: "Country" }) };
}

const optionNames = () => screen.queryAllByRole("option").map((option) => option.textContent);

describe("GuessForm", () => {
  it("hides suggestions until the player types", async () => {
    const { user, input } = setup();

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(input).toHaveAttribute("aria-expanded", "false");

    await user.type(input, "po");

    expect(screen.getByRole("listbox")).toBeVisible();
    expect(input).toHaveAttribute("aria-expanded", "true");
    expect(optionNames()).toEqual(["Poland", "Portugal"]);
  });

  it("submits the first suggestion on Enter and clears the input", async () => {
    const { user, input, onGuess } = setup();

    await user.type(input, "po{Enter}");

    expect(onGuess).toHaveBeenCalledWith({ slug: "poland", name: "Poland" });
    expect(input).toHaveValue("");
  });

  it("submits the first suggestion with the Submit button", async () => {
    const { user, input, onGuess } = setup();

    await user.type(input, "king");
    await user.click(screen.getByRole("button", { name: "Submit" }));

    expect(onGuess).toHaveBeenCalledWith({ slug: "united-kingdom", name: "United Kingdom" });
  });

  it("moves the active suggestion with the arrow keys", async () => {
    const { user, input, onGuess } = setup();

    await user.type(input, "po");
    await user.keyboard("{ArrowDown}");

    const portugal = screen.getByRole("option", { name: "Portugal" });
    expect(portugal).toHaveAttribute("aria-selected", "true");
    expect(input).toHaveAttribute("aria-activedescendant", portugal.id);

    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(onGuess).toHaveBeenCalledWith({ slug: "portugal", name: "Portugal" });
  });

  it("wraps around when moving up from the first suggestion", async () => {
    const { user, input } = setup();

    await user.type(input, "po{ArrowUp}");

    expect(screen.getByRole("option", { name: "Portugal" })).toHaveAttribute("aria-selected", "true");
  });

  it("submits a suggestion when it is clicked", async () => {
    const { user, input, onGuess } = setup();

    await user.type(input, "po");
    await user.click(screen.getByRole("option", { name: "Portugal" }));

    expect(onGuess).toHaveBeenCalledWith({ slug: "portugal", name: "Portugal" });
  });

  it("tells the player when nothing matches and does not submit", async () => {
    const { user, input, onGuess } = setup();

    await user.type(input, "atlantis{Enter}");

    expect(optionNames()).toEqual(["There's no such country"]);
    expect(onGuess).not.toHaveBeenCalled();
  });

  it("does not submit an empty query", async () => {
    const { user, onGuess } = setup();

    await user.click(screen.getByRole("button", { name: "Submit" }));

    expect(onGuess).not.toHaveBeenCalled();
  });

  it("leaves out countries that were already guessed", async () => {
    const { user, input } = setup({ excludedSlugs: new Set(["poland"]) });

    await user.type(input, "po");

    expect(optionNames()).toEqual(["Portugal"]);
  });

  it("closes the suggestions on Escape", async () => {
    const { user, input } = setup();

    await user.type(input, "po{Escape}");

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("disables the input and button", () => {
    const { input } = setup({ disabled: true });

    expect(input).toBeDisabled();
    expect(screen.getByRole("button", { name: "Submit" })).toBeDisabled();
  });
});
