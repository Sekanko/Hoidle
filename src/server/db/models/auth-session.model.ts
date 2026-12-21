import "server-only";

import { type InferSchemaType, model, models, Schema } from "mongoose";

const authSessionSchema = new Schema(
  {
    // SHA-256 of the cookie value: a database leak does not hand out live sessions.
    tokenHash: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    expires: { type: Date, required: true },
  },
  { timestamps: true, collection: "auth_sessions" },
);

// Mongo's TTL monitor removes sessions once they expire.
authSessionSchema.index({ expires: 1 }, { expireAfterSeconds: 0 });

export type AuthSessionDocument = InferSchemaType<typeof authSessionSchema>;

const createAuthSessionModel = () => model("AuthSession", authSessionSchema);

export const AuthSessionModel =
  (models.AuthSession as ReturnType<typeof createAuthSessionModel> | undefined) ??
  createAuthSessionModel();
