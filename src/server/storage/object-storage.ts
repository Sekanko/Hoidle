import "server-only";

export interface ObjectStorage {
  putObject(key: string, body: Buffer, contentType: string): Promise<void>;
  /** Resolves to `null` when the key does not exist. */
  getObject(key: string): Promise<Buffer | null>;
  /** Missing keys are ignored. */
  deleteObject(key: string): Promise<void>;
}
