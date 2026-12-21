import "server-only";

import { type InferSchemaType, model, models, Schema } from "mongoose";

const userSchema = new Schema(
  {
    name: { type: String, default: null, trim: true },
    image: { type: String, default: null },
  },
  { timestamps: true, collection: "users" },
);

export type UserDocument = InferSchemaType<typeof userSchema>;

const createUserModel = () => model("User", userSchema);

export const UserModel =
  (models.User as ReturnType<typeof createUserModel> | undefined) ?? createUserModel();
