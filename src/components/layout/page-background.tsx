import Image from "next/image";

import background from "@/assets/images/background.jpeg";

export function PageBackground() {
  return (
    <div aria-hidden className="fixed inset-0 -z-10">
      <Image
        src={background}
        alt=""
        fill
        sizes="100vw"
        loading="eager"
        placeholder="blur"
        className="object-cover object-center md:object-top"
      />
    </div>
  );
}
