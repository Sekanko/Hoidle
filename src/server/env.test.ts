// @vitest-environment node
import { describe, expect, it } from "vitest";

import { getServerEnv } from "./env";

describe("getServerEnv", () => {
  it.each(["mongodb://mongo:27017/hoi4dle", "mongodb+srv://user:pass@cluster.example.net/hoi4dle"])(
    "accepts %s",
    (uri) => {
      expect(getServerEnv({ MONGODB_URI: uri })).toEqual({ MONGODB_URI: uri });
    },
  );

  it("throws a readable error when MONGODB_URI is missing", () => {
    expect(() => getServerEnv({})).toThrow(/Invalid server environment: MONGODB_URI/);
  });

  it.each(["", "http://mongo:27017", "mongodb://", "postgres://db/hoi4dle"])(
    "rejects %j",
    (uri) => {
      expect(() => getServerEnv({ MONGODB_URI: uri })).toThrow(/MONGODB_URI/);
    },
  );

  it("drops unrelated variables from the result", () => {
    const env = getServerEnv({ MONGODB_URI: "mongodb://mongo/hoi4dle", OTHER: "x" });

    expect(env).toEqual({ MONGODB_URI: "mongodb://mongo/hoi4dle" });
  });
});
