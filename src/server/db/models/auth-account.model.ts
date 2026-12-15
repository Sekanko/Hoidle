import "server-only";

import { type InferSchemaType, model, models, Schema } from "mongoose";

/**
 * Link between a user and their identity at the OAuth provider, with the provider tokens.
 * The access token itself is not stored: Hoidle calls no provider API, it only needs the roles and expiry
 * taken from the verified token.
 */
const authAccountSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    provider: { type: String, required: true },
    // `sub` at the provider: stable even when the login changes.
    providerAccountId: { type: String, required: true },
    login: { type: String, default: null },
    roles: { type: [String], default: [] },
    refreshToken: { type: String, default: null },
    idToken: { type: String, default: null },
    // Expiry of the last verified access token: the roles are refreshed after it.
    accessExpiresAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "auth_accounts" },
);

authAccountSchema.index({ provider: 1, providerAccountId: 1 }, { unique: true });

export type AuthAccountDocument = InferSchemaType<typeof authAccountSchema>;

const createAuthAccountModel = () => model("AuthAccount", authAccountSchema);

export const AuthAccountModel =
  (models.AuthAccount as ReturnType<typeof createAuthAccountModel> | undefined) ??
  createAuthAccountModel();
