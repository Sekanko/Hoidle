import { describe, expect, it } from "vitest";

import { safeRedirectPath } from "./safe-redirect";

describe("safeRedirectPath", () => {
  it.each([
    ["/", "/"],
    ["/borders", "/borders"],
    ["/admin/entities?page=2#top", "/admin/entities?page=2#top"],
    ["/classic/../borders", "/borders"],
  ])("keeps the same-origin path %s", (input, expected) => {
    expect(safeRedirectPath(input)).toBe(expected);
  });

  it.each([
    ["an absolute URL", "https://evil.example/borders"],
    ["a protocol-relative URL", "//evil.example"],
    ["a backslash trick", "/\\evil.example"],
    ["an encoded-backslash-free path that escapes via a scheme", "javascript:alert(1)"],
    ["a relative path", "borders"],
    ["an empty value", ""],
    ["the login page itself", "/login?callbackUrl=/x"],
    ["an Auth.js route", "/api/auth/signout"],
    ["a non-string", ["/borders"]],
    ["a missing value", null],
  ])("falls back for %s", (_, input) => {
    expect(safeRedirectPath(input)).toBe("/");
  });

  it("uses the given fallback", () => {
    expect(safeRedirectPath("https://evil.example", "/classic")).toBe("/classic");
  });
});

describe("safeRedirectPath with dot segments", () => {
  it.each(["/.//evil.example", "/x/..//evil.example", "/%2e//evil.example"])(
    "refuses %s, which resolves to another host", (value) => {
      expect(safeRedirectPath(value)).toBe("/");
    });
});
