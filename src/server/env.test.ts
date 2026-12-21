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

  describe("auth", () => {
    it("rejects a short AUTH_SECRET", () => {
      expect(() => getServerEnv("AUTH_SECRET", { AUTH_SECRET: "short" })).toThrow(
        "Invalid server environment: AUTH_SECRET must be at least 32 characters long",
      );
    });

    it("keeps the issuer verbatim", () => {
      expect(getServerEnv("AUTH_SEKANKO_ISSUER", { AUTH_SEKANKO_ISSUER: "http://localhost:8080" })).toBe(
        "http://localhost:8080",
      );
    });

    it("rejects an issuer that is not an http(s) URL", () => {
      expect(() => getServerEnv("AUTH_SEKANKO_ISSUER", { AUTH_SEKANKO_ISSUER: "localhost:8080" })).toThrow(
        /AUTH_SEKANKO_ISSUER must be an http\(s\) URL/,
      );
    });

    it("requires client credentials", () => {
      expect(() => getServerEnv("AUTH_SEKANKO_ID", {})).toThrow(/AUTH_SEKANKO_ID is not set/);
      expect(() => getServerEnv("AUTH_SEKANKO_SECRET", { AUTH_SEKANKO_SECRET: "" })).toThrow(
        /AUTH_SEKANKO_SECRET must not be empty/,
      );
    });

    it("defaults the admin role to a Hoidle-specific one", () => {
      expect(getServerEnv("AUTH_ADMIN_ROLE", {})).toBe("ROLE_HOIDLE_ADMIN");
    });
  });

  it("validates only the requested variable", () => {
    expect(getServerEnv("MONGODB_URI", { MONGODB_URI: "mongodb://mongo/hoi4dle" })).toBe(
      "mongodb://mongo/hoi4dle",
    );
  });

  describe("AUTH_SEKANKO_ISSUER and AUTH_URL", () => {
    it("accepts an http issuer outside production", () => {
      const source = { AUTH_SEKANKO_ISSUER: "http://localhost:8080", NODE_ENV: "development" };

      expect(getServerEnv("AUTH_SEKANKO_ISSUER", source)).toBe("http://localhost:8080");
    });

    it("requires an https issuer in production", () => {
      expect(() =>
        getServerEnv("AUTH_SEKANKO_ISSUER", { AUTH_SEKANKO_ISSUER: "http://auth.example", NODE_ENV: "production" }),
      ).toThrow("AUTH_SEKANKO_ISSUER must be an https URL in production");
      expect(
        getServerEnv("AUTH_SEKANKO_ISSUER", { AUTH_SEKANKO_ISSUER: "https://auth.example", NODE_ENV: "production" }),
      ).toBe("https://auth.example");
    });

    it("treats AUTH_URL as optional but https in production", () => {
      expect(getServerEnv("AUTH_URL", {})).toBeUndefined();
      expect(getServerEnv("AUTH_URL", { AUTH_URL: "http://localhost:3000" })).toBe("http://localhost:3000");
      expect(() => getServerEnv("AUTH_URL", { AUTH_URL: "http://hoidle.example", NODE_ENV: "production" })).toThrow(
        "AUTH_URL must be an https URL in production",
      );
    });
  });
});
