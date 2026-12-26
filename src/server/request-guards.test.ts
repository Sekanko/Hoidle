// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import { isCrossOrigin, readLimitedText } from "./request-guards";

const post = (body: BodyInit | null, headers: HeadersInit = {}) =>
  new Request("http://localhost/", { method: "POST", body, headers, duplex: "half" } as RequestInit);

describe("readLimitedText", () => {
  it("returns a body up to the limit, counted in bytes", async () => {
    expect(await readLimitedText(post("żó"), 4)).toBe("żó");
    expect(await readLimitedText(post("żó"), 3)).toBeNull();
    expect(await readLimitedText(post(null), 3)).toBe("");
  });

  it("refuses a declared oversize without reading", async () => {
    const request = post("abc", { "content-length": "999" });
    expect(await readLimitedText(request, 10)).toBeNull();
    expect(request.bodyUsed).toBe(false);
  });

  it("stops reading an endless body that declares no length", async () => {
    const pull = vi.fn((controller: ReadableStreamDefaultController) => controller.enqueue(new Uint8Array(10)));
    const cancel = vi.fn();
    expect(await readLimitedText(post(new ReadableStream({ pull, cancel })), 25)).toBeNull();
    expect(cancel).toHaveBeenCalledOnce();
    expect(pull.mock.calls.length).toBeLessThan(10);
  });
});

describe("isCrossOrigin", () => {
  it.each([["same-origin", false], ["same-site", true], ["cross-site", true], ["none", true]])(
    "treats Sec-Fetch-Site %s as cross-origin: %s", (site, expected) => {
      expect(isCrossOrigin(post(null, { "sec-fetch-site": site }))).toBe(expected);
    });

  it("lets clients without the header through", () => {
    expect(isCrossOrigin(post(null))).toBe(false);
  });
});
