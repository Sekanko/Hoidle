import { LogOut } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";

import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/server/auth/current-user";
import { isAllowedAvatarUrl } from "@/shared/avatar-url";

import { signOutAction } from "../actions";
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
      <Link
        href="/profile"
        prefetch={false}
        title="View profile"
        className="flex min-w-0 items-center gap-2 rounded-sm underline-offset-4 hover:underline"
      >
        {isAllowedAvatarUrl(user.image) && (
          <Image src={user.image} alt="" width={32} height={32} className="size-8 rounded-full" />
        )}
        <span className="max-w-32 truncate">{user.name ?? "Player"}</span>
      </Link>
      <form action={signOutAction}>
        <Button
          type="submit"
          variant="ghost"
          size="icon"
          aria-label="Sign out"
          title="Sign out"
          className="text-white hover:bg-transparent hover:text-red-500"
        >
          <LogOut aria-hidden className="size-5" />
        </Button>
      </form>
    </div>
  );
}
