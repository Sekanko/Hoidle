// @vitest-environment node
import { describe, expect, it } from "vitest";

import { getServerEnv } from "./env";

describe("getServerEnv", () => {
  describe("MONGODB_URI", () => {
    it.each([
      "mongodb://mongo:27017/hoi4dle",
      "mongodb+srv://user:pass@cluster.example.net/hoi4dle",
    ])("accepts %s", (uri) => {
      expect(getServerEnv("MONGODB_URI", { MONGODB_URI: uri })).toBe(uri);
    });

    it("reports a missing value", () => {
      expect(() => getServerEnv("MONGODB_URI", {})).toThrow(
        "Invalid server environment: MONGODB_URI is not set",
      );
    });

    it.each(["", "http://mongo:27017", "mongodb://", "postgres://db/hoi4dle"])(
      "rejects %j",
      (uri) => {
        expect(() => getServerEnv("MONGODB_URI", { MONGODB_URI: uri })).toThrow(
          /MONGODB_URI must be a mongodb/,
        );
      },
    );
  });

  describe("DAILY_SEED_SECRET", () => {
    it("accepts a secret of at least 16 characters", () => {
      const secret = "0123456789abcdef";

      expect(getServerEnv("DAILY_SEED_SECRET", { DAILY_SEED_SECRET: secret })).toBe(secret);
    });

    it("rejects a short secret", () => {
      expect(() =>
        getServerEnv("DAILY_SEED_SECRET", { DAILY_SEED_SECRET: "too-short" }),
      ).toThrow("Invalid server environment: DAILY_SEED_SECRET must be at least 16 characters long");
    });

    it("reports a missing secret", () => {
      expect(() => getServerEnv("DAILY_SEED_SECRET", {})).toThrow(/DAILY_SEED_SECRET is not set/);
    });
  });

  it("validates only the requested variable", () => {
    expect(getServerEnv("MONGODB_URI", { MONGODB_URI: "mongodb://mongo/hoi4dle" })).toBe(
      "mongodb://mongo/hoi4dle",
    );
  });
});
