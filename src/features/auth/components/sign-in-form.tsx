"use client";

import { usePathname } from "next/navigation";

import { Button } from "@/components/ui/button";

import { signInAction } from "../actions";
import { AUTH_BUTTON_CLASS } from "./auth-button-class";

type SignInFormProps = {
  /**
   * Where to come back after signing in. When omitted, the current page; the form then hides itself on the
   * login page, which renders its own.
   */
  redirectTo?: string;
  className?: string;
};

export function SignInForm({ redirectTo, className }: SignInFormProps) {
  const pathname = usePathname();
  if (redirectTo === undefined && pathname === "/login") {
    return null;
  }

  return (
    <form action={signInAction} className={className}>
      <input type="hidden" name="redirectTo" value={redirectTo ?? pathname} />
      <Button type="submit" variant="outline" className={AUTH_BUTTON_CLASS}>
        Sign in
      </Button>
    </form>
  );
}
