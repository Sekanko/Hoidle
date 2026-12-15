import Image from "next/image";
import { unstable_rethrow } from "next/navigation";

import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/server/auth/current-user";

import { signOutAction } from "../actions";
import { AUTH_BUTTON_CLASS } from "./auth-button-class";
import { SignInForm } from "./sign-in-form";

/** Reads the session, so it must render behind a `<Suspense>` boundary. */
export async function UserMenu() {
  let user;
  try {
    user = await getCurrentUser();
  } catch (error) {
    unstable_rethrow(error);
    // The game works without accounts, so a broken session lookup must not take the page down with it.
    console.error("Could not read the current user", error);
    return null;
  }

  if (!user) {
    return <SignInForm />;
  }

  return (
    <div className="flex items-center gap-3 rounded-md bg-black/40 py-1 pr-1 pl-2 text-white">
      {user.image && (
        <Image src={user.image} alt="" width={32} height={32} className="size-8 rounded-full" />
      )}
      <span className="max-w-40 truncate">{user.name ?? "Player"}</span>
      <form action={signOutAction}>
        <Button type="submit" variant="outline" className={AUTH_BUTTON_CLASS}>
          Sign out
        </Button>
      </form>
    </div>
  );
}
