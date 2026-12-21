import type { Metadata, Route } from "next";
import { redirect } from "next/navigation";

import { SignInForm } from "@/features/auth/components/sign-in-form";
import { getCurrentUser } from "@/server/auth/current-user";
import { safeRedirectPath } from "@/shared/safe-redirect";

export const metadata: Metadata = {
  title: "Sign in | Hoidle",
};

const ERROR_MESSAGES: Record<string, string> = {
  AccessDenied:
    "Sekanko didn't let you in. Make sure your account is active and your e-mail address is confirmed.",
};
const DEFAULT_ERROR_MESSAGE = "Signing in failed. Please try again.";

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const redirectTo = safeRedirectPath(firstValue(params.callbackUrl));
  const error = firstValue(params.error);

  if (await getCurrentUser()) {
    redirect(redirectTo as Route);
  }

  return (
    <section className="w-full max-w-md rounded-[15px] border border-[rgb(38,42,37)] bg-[rgb(51,56,49)] p-6 text-white shadow-[0_4px_8px_rgb(0,0,0)]">
      <h1 className="mb-2 text-[2rem] font-medium">Sign in</h1>
      <p className="mb-6 text-white/80">
        Use your Sekanko account. You can keep playing without one.
      </p>
      {error && (
        <p role="alert" className="mb-6 rounded-md bg-[rgb(179,0,0)] px-3 py-2">
          {ERROR_MESSAGES[error] ?? DEFAULT_ERROR_MESSAGE}
        </p>
      )}
      <SignInForm redirectTo={redirectTo} className="flex justify-center" />
    </section>
  );
}
