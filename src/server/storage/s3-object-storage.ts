import "server-only";

import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  NoSuchKey,
  NotFound,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

import { getServerEnv } from "../env";
import type { ObjectStorage } from "./object-storage";

export type S3StorageConfig = {
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
};

export type S3ObjectStorage = ObjectStorage & {
  /** Creates the bucket when it does not exist yet (used by the seed script). */
  ensureBucket(): Promise<void>;
};

export function readS3Config(): S3StorageConfig {
  return {
    endpoint: getServerEnv("S3_ENDPOINT"),
    region: getServerEnv("S3_REGION"),
    accessKeyId: getServerEnv("S3_ACCESS_KEY_ID"),
    secretAccessKey: getServerEnv("S3_SECRET_ACCESS_KEY"),
    bucket: getServerEnv("S3_BUCKET_NAME"),
  };
}

export function createS3ObjectStorage(
  config: S3StorageConfig = readS3Config(),
  client: Pick<S3Client, "send"> = createClient(config),
): S3ObjectStorage {
  const { bucket } = config;

  return {
    async putObject(key, body, contentType) {
      await client.send(
        new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType }),
      );
    },

    async deleteObject(key) {
      try {
        await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
      } catch (error) {
        if (error instanceof NoSuchKey) return;
        throw error;
      }
    },

    async getObject(key) {
      try {
        const { Body } = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
        return Body ? Buffer.from(await Body.transformToByteArray()) : null;
      } catch (error) {
        if (error instanceof NoSuchKey) return null;
        throw error;
      }
    },

    async ensureBucket() {
      try {
        await client.send(new HeadBucketCommand({ Bucket: bucket }));
      } catch (error) {
        if (!(error instanceof NotFound)) throw error;
        await client.send(new CreateBucketCommand({ Bucket: bucket }));
      }
    },
  };
}

const clients = new Map<string, S3Client>();

// SeaweedFS serves buckets by path (http://host/bucket/key), not by virtual-host subdomains.
function createClient({ endpoint, region, accessKeyId, secretAccessKey }: S3StorageConfig) {
  const cacheKey = `${endpoint}|${region}|${accessKeyId}`;
  let client = clients.get(cacheKey);
  if (!client) {
    client = new S3Client({
      endpoint,
      region,
      credentials: { accessKeyId, secretAccessKey },
      forcePathStyle: true,
    });
    clients.set(cacheKey, client);
  }
  return client;
}
