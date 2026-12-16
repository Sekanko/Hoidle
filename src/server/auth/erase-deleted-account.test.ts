// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import { eraseDeletedAccount } from "./erase-deleted-account";

describe("eraseDeletedAccount", () => {
  it("deletes saved results before the profile, and leaves an unknown subject untouched", async () => {
    const findUserIdByAccount = vi.fn()
      .mockResolvedValueOnce("user-1")
      .mockResolvedValueOnce(null);
    const deleteResults = vi.fn(async () => {});
    const deleteUserRecords = vi.fn(async () => {});
    const deps = { findUserIdByAccount, deleteResults, deleteUserRecords };

    await eraseDeletedAccount("subject-1", deps);
    await eraseDeletedAccount("subject-2", deps);

    expect(findUserIdByAccount).toHaveBeenCalledWith({ provider: "sekanko", providerAccountId: "subject-1" });
    expect(deleteResults).toHaveBeenCalledTimes(1);
    expect(deleteResults).toHaveBeenCalledWith("user-1");
    expect(deleteUserRecords).toHaveBeenCalledWith("user-1");
    expect(deleteResults.mock.invocationCallOrder[0]).toBeLessThan(deleteUserRecords.mock.invocationCallOrder[0]);
  });
});
