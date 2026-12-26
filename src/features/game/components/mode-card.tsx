import Image from "next/image";
import Link from "next/link";

import type { GameMode } from "@/shared/game-modes";

import { GAME_MODE_META } from "../game-mode-meta";

type ModeCardProps = {
  mode: GameMode;
  className?: string;
  /** Shows the card without a link. */
  disabled?: boolean;
};

export function ModeCard({ mode, className = "", disabled = false }: ModeCardProps) {
  const { label, href, image } = GAME_MODE_META[mode];

  if (disabled) {
    return (
      <div className={`relative ${className}`}>
        <Image
          src={image}
          alt={`${label} mode (unavailable)`}
          sizes="(max-width: 425px) 40vw, 170px"
          loading="eager"
          className="h-auto w-full rounded-[3px] opacity-60 shadow-[0_2px_8px_rgba(0,0,0,0.5)] grayscale"
        />
        <span className="absolute inset-x-0 bottom-0 rounded-b-[3px] bg-black/85 py-1.5 text-center text-sm font-semibold text-white">
          Unavailable
        </span>
      </div>
    );
  }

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
