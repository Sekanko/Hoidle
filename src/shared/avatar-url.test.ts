import { describe, expect, it } from "vitest";

import { isAllowedAvatarUrl, safeAvatarUrl } from "./avatar-url";

describe("isAllowedAvatarUrl", () => {
  it("accepts a Discord avatar", () => {
    expect(isAllowedAvatarUrl("https://cdn.discordapp.com/avatars/1/abc.png?size=128")).toBe(true);
  });

  it.each([
    "http://cdn.discordapp.com/avatars/1/abc.png",
    "https://cdn.discordapp.com/emojis/1.png",
    "https://cdn.discordapp.com.evil.example/avatars/1/abc.png",
    "https://evil.example/avatars/1/abc.png",
    "https://user@cdn.discordapp.com/avatars/1/abc.png",
    "https://cdn.discordapp.com:8443/avatars/1/abc.png",
    "https://cdn.discordapp.com/avatars/../x.png",
    "javascript:alert(1)",
    "not a url",
    "",
    null,
    undefined,
    42,
  ])("rejects %j", (value) => {
    expect(isAllowedAvatarUrl(value)).toBe(false);
  });
});

describe("safeAvatarUrl", () => {
  it("returns null for anything not allowed", () => {
    expect(safeAvatarUrl("https://evil.example/a.png")).toBeNull();
    expect(safeAvatarUrl("https://cdn.discordapp.com/avatars/1/a.png")).toBe("https://cdn.discordapp.com/avatars/1/a.png");
  });
});
