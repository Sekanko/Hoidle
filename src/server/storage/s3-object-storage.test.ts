// @vitest-environment node
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  NoSuchKey,
  NotFound,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { describe, expect, it, vi } from "vitest";

import { createS3ObjectStorage, type S3StorageConfig } from "./s3-object-storage";

const CONFIG: S3StorageConfig = {
  endpoint: "http://seaweedfs-s3:8333",
  region: "us-east-1",
  accessKeyId: "key",
  secretAccessKey: "secret",
  bucket: "hoi4dle",
};

function setup(send: (command: unknown) => unknown) {
  const client = { send: vi.fn(async (command: unknown) => send(command)) };
  return { client, storage: createS3ObjectStorage(CONFIG, client as never) };
}

const missing = (Error: typeof NoSuchKey | typeof NotFound) =>
  new Error({ message: "missing", $metadata: {} });

describe("createS3ObjectStorage", () => {
  it("puts objects into the configured bucket", async () => {
    const { client, storage } = setup(() => ({}));

    await storage.putObject("entities/a.webp", Buffer.from("bytes"), "image/webp");

    const [command] = client.send.mock.calls[0];
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect((command as PutObjectCommand).input).toEqual({
      Bucket: "hoi4dle",
      Key: "entities/a.webp",
      Body: Buffer.from("bytes"),
      ContentType: "image/webp",
    });
  });

  it("reads an object into a Buffer", async () => {
    const { client, storage } = setup(() => ({
      Body: { transformToByteArray: async () => new Uint8Array([1, 2, 3]) },
    }));

    expect(await storage.getObject("entities/a.webp")).toEqual(Buffer.from([1, 2, 3]));
    const [command] = client.send.mock.calls[0];
    expect(command).toBeInstanceOf(GetObjectCommand);
    expect((command as GetObjectCommand).input).toEqual({ Bucket: "hoi4dle", Key: "entities/a.webp" });
  });

  it("deletes an object and ignores one that is already gone", async () => {
    const present = setup(() => ({}));
    await present.storage.deleteObject("entities/a.webp");
    expect(present.client.send.mock.calls[0][0]).toBeInstanceOf(DeleteObjectCommand);
    expect((present.client.send.mock.calls[0][0] as DeleteObjectCommand).input).toEqual({
      Bucket: "hoi4dle",
      Key: "entities/a.webp",
    });

    const absent = setup(() => {
      throw missing(NoSuchKey);
    });
    await expect(absent.storage.deleteObject("entities/missing.webp")).resolves.toBeUndefined();
  });

  it("resolves to null for a missing key", async () => {
    const { storage } = setup(() => {
      throw missing(NoSuchKey);
    });

    expect(await storage.getObject("entities/missing.webp")).toBeNull();
  });

  it("rethrows other storage errors", async () => {
    const { storage } = setup(() => {
      throw new Error("AccessDenied");
    });

    await expect(storage.getObject("entities/a.webp")).rejects.toThrow("AccessDenied");
  });

  it("creates the bucket only when it does not exist", async () => {
    const existing = setup(() => ({}));
    await existing.storage.ensureBucket();
    expect(existing.client.send).toHaveBeenCalledOnce();
    expect(existing.client.send.mock.calls[0][0]).toBeInstanceOf(HeadBucketCommand);

    const absent = setup((command) => {
      if (command instanceof HeadBucketCommand) throw missing(NotFound);
      return {};
    });
    await absent.storage.ensureBucket();
    expect(absent.client.send.mock.calls[1][0]).toBeInstanceOf(CreateBucketCommand);
  });
});
