import "server-only";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";

import { createMongoAuthRepository } from "../db/repositories/auth.repository";
import { getServerEnv } from "../env";
import { resolveAccountAccess } from "./account-access.service";
import { auth } from "./auth";
import { createSekankoClient } from "./sekanko-oidc";
import { SESSION_COOKIE_NAMES } from "./session-cookie";

export type CurrentUser = {
  id: string;
  name: string | null;
  image: string | null;
  isAdmin: boolean;
};

/**
 * The signed-in user with roles no older than one SekankoAuth access token, or `null` for guests and for
 * accounts SekankoAuth no longer accepts. The single entry point for authorization decisions.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  // Auth.js generates random values before it reads the request, which prerendering refuses.
  await connection();
  const cookieStore = await cookies();
  if (!SESSION_COOKIE_NAMES.some((name) => cookieStore.has(name))) return null;
  const session = await auth();
  const user = session?.user;
  if (!user?.id) {
    return null;
  }

  const access = await resolveAccountAccess(user.id, {
    repository: createMongoAuthRepository(),
    client: createSekankoClient(),
  });
  if (access.status === "revoked") {
    return null;
  }

  return {
    id: user.id,
    name: user.name ?? null,
    image: user.image ?? null,
    isAdmin: access.status === "active" && access.roles.includes(getServerEnv("AUTH_ADMIN_ROLE")),
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

/** Hides admin-only pages and actions from everyone else, as if they did not exist. */
export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (!user.isAdmin) {
    notFound();
  }
  return user;
}
