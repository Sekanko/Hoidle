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

  describe("S3", () => {
    it.each(["http://seaweedfs-s3:8333", "https://s3.example.com"])("accepts endpoint %s", (url) => {
      expect(getServerEnv("S3_ENDPOINT", { S3_ENDPOINT: url })).toBe(url);
    });

    it.each(["seaweedfs:8333", "ftp://seaweedfs:8333", ""])("rejects endpoint %j", (url) => {
      expect(() => getServerEnv("S3_ENDPOINT", { S3_ENDPOINT: url })).toThrow(
        "Invalid server environment: S3_ENDPOINT must be an http(s) URL",
      );
    });

    it("defaults the region", () => {
      expect(getServerEnv("S3_REGION", {})).toBe("us-east-1");
    });

    it.each(["hoi4dle", "hoi4dle-media", "app.media-01"])("accepts bucket %s", (bucket) => {
      expect(getServerEnv("S3_BUCKET_NAME", { S3_BUCKET_NAME: bucket })).toBe(bucket);
    });

    it.each(["Hoi4dle", "ab", "-hoi4dle", "hoi4dle_media"])("rejects bucket %j", (bucket) => {
      expect(() => getServerEnv("S3_BUCKET_NAME", { S3_BUCKET_NAME: bucket })).toThrow(
        /S3_BUCKET_NAME must be a valid S3 bucket name/,
      );
    });

    it("requires credentials", () => {
      expect(() => getServerEnv("S3_ACCESS_KEY_ID", {})).toThrow(/S3_ACCESS_KEY_ID is not set/);
      expect(() => getServerEnv("S3_SECRET_ACCESS_KEY", { S3_SECRET_ACCESS_KEY: "" })).toThrow(
        /S3_SECRET_ACCESS_KEY must not be empty/,
      );
    });
  });

  it("validates only the requested variable", () => {
    expect(getServerEnv("MONGODB_URI", { MONGODB_URI: "mongodb://mongo/hoi4dle" })).toBe(
      "mongodb://mongo/hoi4dle",
    );
  });
});
