"use server";

import type { Route } from "next";
import { redirect } from "next/navigation";

import { SEKANKO_PROVIDER_ID } from "@/server/auth/account-access.service";
import { auth, signIn, signOut } from "@/server/auth/auth";
import { requestOrigin } from "@/server/auth/request-origin";
import { createSekankoClient } from "@/server/auth/sekanko-oidc";
import { createMongoAuthRepository } from "@/server/db/repositories/auth.repository";
import { safeRedirectPath } from "@/shared/safe-redirect";

export async function signInAction(formData: FormData): Promise<void> {
  await signIn(SEKANKO_PROVIDER_ID, { redirectTo: safeRedirectPath(formData.get("redirectTo")) });
}

/**
 * Ends the Hoidle session and then the SekankoAuth one (RP-initiated logout), which also revokes the refresh
 * token there. The provider tokens are shared by the user's devices, so this signs them out everywhere.
 */
export async function signOutAction(): Promise<void> {
  const session = await auth();
  let destination: string | null = null;

  if (session?.user?.id) {
    const repository = createMongoAuthRepository();
    const account = await repository.findAccountByUser(session.user.id, SEKANKO_PROVIDER_ID);
    if (account?.idToken) {
      destination = await createSekankoClient()
        .endSessionUrl({ idToken: account.idToken, postLogoutRedirectUri: `${await requestOrigin()}/` })
        .catch((error: unknown) => {
          console.error("Could not build the SekankoAuth logout URL", error);
          return null;
        });
    }
    if (account) {
      await repository.clearTokens(account.id);
      await repository.deleteSessionsOfUser(account.userId);
    }
  }

  await signOut({ redirect: false });
  if (destination) {
    redirect(destination as Route);
  }
  redirect("/");
}
