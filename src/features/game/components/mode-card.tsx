import Image from "next/image";
import Link from "next/link";

import type { GameMode } from "@/shared/game-modes";

import { GAME_MODE_META } from "../game-mode-meta";

type ModeCardProps = {
  mode: GameMode;
  className?: string;
};

export function ModeCard({ mode, className = "" }: ModeCardProps) {
  const { label, href, image } = GAME_MODE_META[mode];

  return (
    <Link
      href={href}
      className={`group block rounded-[3px] outline-none ${className}`}
    >
      <Image
        src={image}
        alt={`${label} mode`}
        sizes="(max-width: 425px) 40vw, 170px"
        loading="eager"
        className="h-auto w-full rounded-[3px] shadow-[0_12px_32px_rgba(0,0,0,0.85),0_2px_8px_rgba(0,0,0,0.5)] transition-transform duration-300 group-hover:scale-105 group-focus-visible:scale-105"
      />
    </Link>
  );
}
