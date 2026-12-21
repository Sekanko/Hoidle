import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { SegmentError } from "./segment-error";

describe("SegmentError", () => {
  it("shows a generic message without leaking error details", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    render(<SegmentError error={new Error("connect ECONNREFUSED mongo:27017")} retry={vi.fn()} />);

    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
    expect(screen.queryByText(/ECONNREFUSED/)).not.toBeInTheDocument();
  });

  it("retries the segment when the player asks to", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const retry = vi.fn();
    render(<SegmentError error={new Error("boom")} retry={retry} />);

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(retry).toHaveBeenCalledOnce();
  });
});
