import Image from "next/image";
import Link from "next/link";

import logo from "@/assets/images/logo.png";

export function SiteHeader() {
  return (
    <header className="mt-4 mb-20 flex justify-center">
      <Link href="/" className="rounded-md">
        <Image
          src={logo}
          alt="Hoidle"
          sizes="(max-width: 800px) 240px, 30vw"
          loading="eager"
          fetchPriority="high"
          className="h-auto w-[max(30vw,15rem)] max-w-full rounded-md bg-black/40 p-2"
        />
      </Link>
    </header>
  );
}
