import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";

import logo from "@/assets/images/logo.png";
import { UserMenu } from "@/features/auth/components/user-menu";

export function SiteHeader() {
  return (
    <header className="relative mt-4 mb-20 flex flex-col items-center gap-4 px-4 sm:block sm:text-center">
      <Link href="/" className="inline-block rounded-md">
        <Image
          src={logo}
          alt="Hoidle"
          sizes="(max-width: 800px) 240px, 30vw"
          loading="eager"
          fetchPriority="high"
          className="h-auto w-[max(30vw,15rem)] max-w-full rounded-md bg-black/40 p-2"
        />
      </Link>
      <div className="flex justify-center sm:absolute sm:top-0 sm:right-4">
        <Suspense fallback={null}>
          <UserMenu />
        </Suspense>
      </div>
    </header>
  );
}
