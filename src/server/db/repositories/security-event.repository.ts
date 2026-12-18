import "server-only";

import { connectToDatabase } from "../connection";
import { ProcessedSecurityEventModel } from "../models/processed-security-event.model";

export async function wasSecurityEventProcessed(jti: string): Promise<boolean> {
  await connectToDatabase();
  return (await ProcessedSecurityEventModel.exists({ _id: jti })) !== null;
}

/** Idempotent: remembering the same notice twice is not an error. */
export async function markSecurityEventProcessed(jti: string): Promise<void> {
  await connectToDatabase();
  await ProcessedSecurityEventModel.updateOne({ _id: jti }, { $setOnInsert: { createdAt: new Date() } }, { upsert: true });
}
