// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import { eraseDeletedAccount } from "@/server/auth/erase-deleted-account";
import { createSekankoClient } from "@/server/auth/sekanko-oidc";
import {
  markSecurityEventProcessed,
  wasSecurityEventProcessed,
} from "@/server/db/repositories/security-event.repository";

import { POST } from "./route";

vi.mock("@/server/auth/sekanko-oidc", () => ({ createSekankoClient: vi.fn() }));
vi.mock("@/server/db/repositories/security-event.repository", () => ({
  wasSecurityEventProcessed: vi.fn(),
  markSecurityEventProcessed: vi.fn(),
}));
vi.mock("@/server/auth/erase-deleted-account", () => ({ eraseDeletedAccount: vi.fn() }));

const SUBJECT = "cc3e7395-e2f8-4b56-8ceb-87b776cf73ee";

function post(token: string, contentType = "application/secevent+jwt"): Request {
  return new Request("http://localhost/api/auth/account-deleted", {
    method: "POST",
    headers: { "content-type": contentType },
    body: token,
  });
}

beforeEach(() => {
  vi.mocked(createSekankoClient).mockReturnValue({
    verifyAccountDeletion: vi.fn(async () => ({ subject: SUBJECT, jti: "notice-1" })),
  } as never);
  vi.mocked(eraseDeletedAccount).mockResolvedValue(undefined);
  vi.mocked(wasSecurityEventProcessed).mockResolvedValue(false);
  vi.mocked(markSecurityEventProcessed).mockResolvedValue(undefined);
});

describe("POST /api/auth/account-deleted", () => {
  it("erases the account named by a valid notice and accepts it", async () => {
    const response = await POST(post("signed-token"));

    expect(response.status).toBe(202);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(eraseDeletedAccount).toHaveBeenCalledWith(SUBJECT);
  });

  it("remembers the notice id after erasing", async () => {
    await POST(post("signed-token"));

    expect(markSecurityEventProcessed).toHaveBeenCalledWith("notice-1");
  });

  it("answers a replayed notice id the same way without erasing again", async () => {
    vi.mocked(wasSecurityEventProcessed).mockResolvedValue(true);

    const response = await POST(post("signed-token"));

    expect(response.status).toBe(202);
    expect(eraseDeletedAccount).not.toHaveBeenCalled();
  });

  it("does not remember a notice whose erasure failed", async () => {
    vi.mocked(eraseDeletedAccount).mockRejectedValue(new Error("db down"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await POST(post("signed-token"));

    expect(response.status).toBe(500);
    expect(markSecurityEventProcessed).not.toHaveBeenCalled();
  });

  it("accepts a repeated notice for an account that is already gone", async () => {
    const response = await POST(post("signed-token"));

    expect(response.status).toBe(202);
  });

  it("refuses a body that is not a security event token", async () => {
    const response = await POST(post("{}", "application/json"));

    expect(response.status).toBe(415);
    expect(eraseDeletedAccount).not.toHaveBeenCalled();
  });

  it("refuses a token the issuer did not sign for this app", async () => {
    vi.mocked(createSekankoClient).mockReturnValue({
      verifyAccountDeletion: vi.fn(async () => {
        throw new Error("bad token");
      }),
    } as never);

    expect((await POST(post("nope"))).status).toBe(401);
    expect(eraseDeletedAccount).not.toHaveBeenCalled();
  });

  it("asks the sender to retry when the local delete fails", async () => {
    vi.mocked(eraseDeletedAccount).mockRejectedValue(new Error("mongo down"));

    expect((await POST(post("signed-token"))).status).toBe(500);
  });
});
