import "server-only";

import { model, models, Schema } from "mongoose";

/** Seconds a notice id is remembered. Longer than the accepted age of a Security Event Token. */
export const PROCESSED_EVENT_TTL_SECONDS = 15 * 60;

const schema = new Schema(
  {
    // The jti of the Security Event Token.
    _id: { type: String, required: true },
    createdAt: { type: Date, required: true, default: () => new Date() },
  },
  { collection: "processed_security_events" },
);

// Mongo's TTL monitor forgets a notice once a replay would be refused for age anyway.
schema.index({ createdAt: 1 }, { expireAfterSeconds: PROCESSED_EVENT_TTL_SECONDS });

const createModel = () => model("ProcessedSecurityEvent", schema);
export const ProcessedSecurityEventModel =
  (models.ProcessedSecurityEvent as ReturnType<typeof createModel> | undefined) ?? createModel();
