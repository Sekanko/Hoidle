import "server-only";

import { createHash } from "node:crypto";

import { isValidObjectId } from "mongoose";

import { connectToDatabase } from "../connection";
import { AuthAccountModel } from "../models/auth-account.model";
import { AuthSessionModel } from "../models/auth-session.model";
import { UserModel } from "../models/user.model";

export type UserProfile = { name: string | null; image: string | null };

export type StoredUser = UserProfile & { id: string };

/** What a verified token exchange yields; the access token itself is never stored. */
export type ProviderTokens = {
  login: string;
  roles: string[];
  refreshToken: string | null;
  idToken: string | null;
  accessExpiresAt: Date;
};

export type ProviderIdentity = { provider: string; providerAccountId: string };

export type StoredAccount = ProviderIdentity & {
  id: string;
  userId: string;
  login: string | null;
  roles: string[];
  refreshToken: string | null;
  idToken: string | null;
  accessExpiresAt: Date | null;
};

export type StoredSession = { userId: string; expires: Date };

export interface AuthRepository {
  createUser(profile: UserProfile): Promise<StoredUser>;
  findUser(id: string): Promise<StoredUser | null>;
  findUserByAccount(identity: ProviderIdentity): Promise<StoredUser | null>;
  updateUser(id: string, profile: Partial<UserProfile>): Promise<StoredUser | null>;
  linkAccount(account: ProviderIdentity & { userId: string; tokens: ProviderTokens }): Promise<void>;
  /** Stores the tokens of a new sign-in to an already linked account. */
  saveSignInTokens(identity: ProviderIdentity, tokens: ProviderTokens): Promise<void>;
  findAccountByUser(userId: string, provider: string): Promise<StoredAccount | null>;
  /**
   * Compare-and-set on the refresh token: resolves to `false` when another request already rotated it,
   * so a stale writer never overwrites newer tokens.
   */
  replaceTokens(accountId: string, expectedRefreshToken: string, tokens: ProviderTokens): Promise<boolean>;
  clearTokens(accountId: string): Promise<void>;
  createSession(sessionToken: string, session: StoredSession): Promise<void>;
  findSessionAndUser(sessionToken: string): Promise<{ session: StoredSession; user: StoredUser } | null>;
  updateSessionExpiry(sessionToken: string, expires: Date): Promise<StoredSession | null>;
  deleteSession(sessionToken: string): Promise<void>;
  deleteSessionsOfUser(userId: string): Promise<void>;
  /** The local user id linked to this provider account, or null when this app has no such account. */
  findUserIdByAccount(identity: ProviderIdentity): Promise<string | null>;
  /**
   * Removes every session, the user and every linked provider account. The accounts go last: until then a retried
   * deletion can still find the user by its provider account.
   */
  deleteUserRecords(userId: string): Promise<void>;
}

export function hashSessionToken(sessionToken: string): string {
  return createHash("sha256").update(sessionToken).digest("hex");
}

type UserLike = { _id: { toString(): string }; name?: string | null; image?: string | null };

function toUser(doc: UserLike): StoredUser {
  return { id: doc._id.toString(), name: doc.name ?? null, image: doc.image ?? null };
}

function tokenFields(tokens: ProviderTokens) {
  return {
    login: tokens.login,
    roles: tokens.roles,
    refreshToken: tokens.refreshToken,
    idToken: tokens.idToken,
    accessExpiresAt: tokens.accessExpiresAt,
  };
}

export function createMongoAuthRepository(): AuthRepository {
  return {
    async createUser(profile) {
      await connectToDatabase();
      const doc = await UserModel.create(profile);
      return toUser(doc);
    },

    async findUser(id) {
      if (!isValidObjectId(id)) return null;
      await connectToDatabase();
      const doc = await UserModel.findById(id).lean();
      return doc ? toUser(doc) : null;
    },

    async findUserByAccount({ provider, providerAccountId }) {
      await connectToDatabase();
      const account = await AuthAccountModel.findOne({ provider, providerAccountId }, { userId: 1 }).lean();
      if (!account) return null;
      const doc = await UserModel.findById(account.userId).lean();
      return doc ? toUser(doc) : null;
    },

    async updateUser(id, profile) {
      if (!isValidObjectId(id)) return null;
      await connectToDatabase();
      const doc = await UserModel.findByIdAndUpdate(id, { $set: profile }, { returnDocument: "after", runValidators: true }).lean();
      return doc ? toUser(doc) : null;
    },

    async linkAccount({ userId, provider, providerAccountId, tokens }) {
      await connectToDatabase();
      await AuthAccountModel.create({ userId, provider, providerAccountId, ...tokenFields(tokens) });
    },

    async saveSignInTokens({ provider, providerAccountId }, tokens) {
      await connectToDatabase();
      await AuthAccountModel.updateOne({ provider, providerAccountId }, { $set: tokenFields(tokens) });
    },

    async findAccountByUser(userId, provider) {
      if (!isValidObjectId(userId)) return null;
      await connectToDatabase();
      const doc = await AuthAccountModel.findOne({ userId, provider }).lean();
      if (!doc) return null;
      return {
        id: doc._id.toString(),
        userId: doc.userId.toString(),
        provider: doc.provider,
        providerAccountId: doc.providerAccountId,
        login: doc.login ?? null,
        roles: doc.roles,
        refreshToken: doc.refreshToken ?? null,
        idToken: doc.idToken ?? null,
        accessExpiresAt: doc.accessExpiresAt ?? null,
      };
    },

    async replaceTokens(accountId, expectedRefreshToken, tokens) {
      await connectToDatabase();
      const result = await AuthAccountModel.updateOne(
        { _id: accountId, refreshToken: expectedRefreshToken },
        { $set: tokenFields(tokens) },
      );
      return result.matchedCount > 0;
    },

    async clearTokens(accountId) {
      await connectToDatabase();
      await AuthAccountModel.updateOne(
        { _id: accountId },
        { $set: { refreshToken: null, idToken: null, accessExpiresAt: null, roles: [] } },
      );
    },

    async createSession(sessionToken, { userId, expires }) {
      await connectToDatabase();
      await AuthSessionModel.create({ tokenHash: hashSessionToken(sessionToken), userId, expires });
    },

    async findSessionAndUser(sessionToken) {
      await connectToDatabase();
      const session = await AuthSessionModel.findOne({ tokenHash: hashSessionToken(sessionToken) }).lean();
      if (!session) return null;
      const user = await UserModel.findById(session.userId).lean();
      if (!user) return null;
      return { session: { userId: session.userId.toString(), expires: session.expires }, user: toUser(user) };
    },

    async updateSessionExpiry(sessionToken, expires) {
      await connectToDatabase();
      const session = await AuthSessionModel.findOneAndUpdate(
        { tokenHash: hashSessionToken(sessionToken) },
        { $set: { expires } },
        { returnDocument: "after" },
      ).lean();
      return session ? { userId: session.userId.toString(), expires: session.expires } : null;
    },

    async deleteSession(sessionToken) {
      await connectToDatabase();
      await AuthSessionModel.deleteOne({ tokenHash: hashSessionToken(sessionToken) });
    },

    async deleteSessionsOfUser(userId) {
      if (!isValidObjectId(userId)) return;
      await connectToDatabase();
      await AuthSessionModel.deleteMany({ userId });
    },

    async findUserIdByAccount({ provider, providerAccountId }) {
      await connectToDatabase();
      const account = await AuthAccountModel.findOne({ provider, providerAccountId }, { userId: 1 }).lean();
      return account ? account.userId.toString() : null;
    },

    async deleteUserRecords(userId) {
      if (!isValidObjectId(userId)) return;
      await connectToDatabase();
      await Promise.all([AuthSessionModel.deleteMany({ userId }), UserModel.deleteOne({ _id: userId })]);
      await AuthAccountModel.deleteMany({ userId });
    },
  };
}
