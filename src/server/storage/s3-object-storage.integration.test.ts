// @vitest-environment node
import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createS3ObjectStorage } from "./s3-object-storage";

const endpoint = process.env.S3_TEST_ENDPOINT;

describe.skipIf(!endpoint)("S3 object storage (integration)", () => {
  const storage = createS3ObjectStorage({
    endpoint: endpoint!,
    region: "us-east-1",
    accessKeyId: process.env.S3_TEST_ACCESS_KEY_ID ?? "hoi4dle-dev",
    secretAccessKey: process.env.S3_TEST_SECRET_ACCESS_KEY ?? "hoi4dle-dev-secret-change-me",
    bucket: `hoi4dle-test-${process.pid}`,
  });

  it("creates the bucket idempotently and round-trips an object", async () => {
    await storage.ensureBucket();
    await storage.ensureBucket();

    const key = `entities/${randomUUID()}.webp`;
    await storage.putObject(key, Buffer.from("webp-bytes"), "image/webp");

    await expect(storage.getObject(key)).resolves.toEqual(Buffer.from("webp-bytes"));
  });

  it("resolves to null for a missing key", async () => {
    await storage.ensureBucket();

    await expect(storage.getObject(`entities/${randomUUID()}.webp`)).resolves.toBeNull();
  });
});
