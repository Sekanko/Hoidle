// @vitest-environment node
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { connectToDatabase, disconnectFromDatabase } from "../connection";
import { AuthAccountModel } from "../models/auth-account.model";
import { AuthSessionModel } from "../models/auth-session.model";
import { UserModel } from "../models/user.model";
import { createMongoAuthRepository, hashSessionToken, type ProviderTokens } from "./auth.repository";

const testUri = process.env.MONGODB_TEST_URI;

const IDENTITY = { provider: "sekanko", providerAccountId: "sub-1" };

function tokens(overrides: Partial<ProviderTokens> = {}): ProviderTokens {
  return {
    login: "sekanko",
    roles: ["ROLE_USER"],
    refreshToken: "rt-1",
    idToken: "id-1",
    accessExpiresAt: new Date("2027-01-01T00:15:00Z"),
    ...overrides,
  };
}

describe.skipIf(!testUri)("Mongo auth repository (integration)", () => {
  const repository = createMongoAuthRepository();

  beforeAll(async () => {
    const uri = new URL(testUri!);
    uri.pathname = `/hoi4dle-auth-test-${process.pid}`;
    process.env.MONGODB_URI = uri.toString();
    await connectToDatabase();
    await Promise.all([AuthAccountModel.syncIndexes(), AuthSessionModel.syncIndexes()]);
  });

  beforeEach(async () => {
    await Promise.all([UserModel.deleteMany({}), AuthAccountModel.deleteMany({}), AuthSessionModel.deleteMany({})]);
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await disconnectFromDatabase();
  });

  async function linkedUser() {
    const user = await repository.createUser({ name: "Sekanko", image: null });
    await repository.linkAccount({ ...IDENTITY, userId: user.id, tokens: tokens() });
    const account = await repository.findAccountByUser(user.id, "sekanko");
    return { user, account: account! };
  }

  describe("users and accounts", () => {
    it("finds a user through the linked account", async () => {
      const { user, account } = await linkedUser();

      await expect(repository.findUserByAccount(IDENTITY)).resolves.toEqual(user);
      expect(account).toMatchObject({ userId: user.id, ...IDENTITY, ...tokens() });
    });

    it("links each provider account only once", async () => {
      const { user } = await linkedUser();

      await expect(repository.linkAccount({ ...IDENTITY, userId: user.id, tokens: tokens() })).rejects.toThrow(
        /duplicate key/,
      );
    });

    it("treats malformed ids as unknown", async () => {
      await expect(repository.findUser("not-an-id")).resolves.toBeNull();
      await expect(repository.findAccountByUser("not-an-id", "sekanko")).resolves.toBeNull();
    });

    it("updates only the given profile fields", async () => {
      const user = await repository.createUser({ name: "Old", image: "https://cdn.discordapp.com/avatars/1/a.png" });

      await expect(repository.updateUser(user.id, { name: "New" })).resolves.toEqual({
        id: user.id,
        name: "New",
        image: "https://cdn.discordapp.com/avatars/1/a.png",
      });
    });

    it("stores the tokens of a new sign-in", async () => {
      const { user } = await linkedUser();

      await repository.saveSignInTokens(IDENTITY, tokens({ refreshToken: "rt-2", roles: ["ROLE_HOIDLE_ADMIN"] }));

      await expect(repository.findAccountByUser(user.id, "sekanko")).resolves.toMatchObject({
        refreshToken: "rt-2",
        roles: ["ROLE_HOIDLE_ADMIN"],
      });
    });
  });

  describe("token rotation", () => {
    it("replaces tokens while the expected refresh token is still current", async () => {
      const { user, account } = await linkedUser();

      await expect(repository.replaceTokens(account.id, "rt-1", tokens({ refreshToken: "rt-2" }))).resolves.toBe(true);
      await expect(repository.findAccountByUser(user.id, "sekanko")).resolves.toMatchObject({ refreshToken: "rt-2" });
    });

    it("refuses to overwrite tokens another request already rotated", async () => {
      const { user, account } = await linkedUser();
      await repository.replaceTokens(account.id, "rt-1", tokens({ refreshToken: "rt-2" }));

      await expect(repository.replaceTokens(account.id, "rt-1", tokens({ refreshToken: "rt-stale" }))).resolves.toBe(
        false,
      );
      await expect(repository.findAccountByUser(user.id, "sekanko")).resolves.toMatchObject({ refreshToken: "rt-2" });
    });

    it("clears tokens and roles", async () => {
      const { user, account } = await linkedUser();

      await repository.clearTokens(account.id);

      await expect(repository.findAccountByUser(user.id, "sekanko")).resolves.toMatchObject({
        refreshToken: null,
        idToken: null,
        accessExpiresAt: null,
        roles: [],
      });
    });
  });

  describe("sessions", () => {
    const expires = new Date("2027-01-31T00:00:00Z");

    it("stores only a hash of the session token", async () => {
      const { user } = await linkedUser();

      await repository.createSession("secret-token", { userId: user.id, expires });

      const stored = await AuthSessionModel.findOne().lean();
      expect(stored?.tokenHash).toBe(hashSessionToken("secret-token"));
      expect(JSON.stringify(stored)).not.toContain("secret-token");
      await expect(repository.findSessionAndUser("secret-token")).resolves.toEqual({
        session: { userId: user.id, expires },
        user,
      });
      await expect(repository.findSessionAndUser("other-token")).resolves.toBeNull();
    });

    it("extends and deletes a session", async () => {
      const { user } = await linkedUser();
      await repository.createSession("token", { userId: user.id, expires });
      const later = new Date("2027-02-28T00:00:00Z");

      await expect(repository.updateSessionExpiry("token", later)).resolves.toEqual({ userId: user.id, expires: later });
      await repository.deleteSession("token");

      await expect(repository.findSessionAndUser("token")).resolves.toBeNull();
    });

    it("ends every session of one user only", async () => {
      const { user } = await linkedUser();
      const other = await repository.createUser({ name: "Other", image: null });
      await repository.createSession("a", { userId: user.id, expires });
      await repository.createSession("b", { userId: user.id, expires });
      await repository.createSession("c", { userId: other.id, expires });

      await repository.deleteSessionsOfUser(user.id);

      await expect(repository.findSessionAndUser("a")).resolves.toBeNull();
      await expect(repository.findSessionAndUser("b")).resolves.toBeNull();
      await expect(repository.findSessionAndUser("c")).resolves.not.toBeNull();
    });

    it("removes one linked player and leaves the other", async () => {
      const { user } = await linkedUser();
      const other = await repository.createUser({ name: "Other", image: null });
      await repository.linkAccount({
        provider: "sekanko",
        providerAccountId: "sub-2",
        userId: other.id,
        tokens: tokens(),
      });
      await repository.createSession("gone", { userId: user.id, expires });
      await repository.createSession("kept", { userId: other.id, expires });

      await expect(repository.findUserIdByAccount(IDENTITY)).resolves.toBe(user.id);
      await repository.deleteUserRecords(user.id);

      await expect(repository.findUserIdByAccount(IDENTITY)).resolves.toBeNull();
      await expect(repository.findUser(user.id)).resolves.toBeNull();
      await expect(repository.findSessionAndUser("gone")).resolves.toBeNull();
      await expect(repository.findUser(other.id)).resolves.toEqual(other);
      await expect(repository.findSessionAndUser("kept")).resolves.not.toBeNull();
    });

    it("lets MongoDB remove expired sessions", async () => {
      const indexes = await AuthSessionModel.collection.indexes();

      expect(indexes).toContainEqual(expect.objectContaining({ key: { expires: 1 }, expireAfterSeconds: 0 }));
    });
  });
});
