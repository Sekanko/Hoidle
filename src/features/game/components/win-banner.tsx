"use client";

import { useEffect, useRef } from "react";

import type { GameMode } from "@/shared/game-modes";

import { ModeCard } from "./mode-card";

type WinBannerProps = {
  /** Left out when the other mode is turned off. */
  nextMode?: GameMode;
};

export function WinBanner({ nextMode }: WinBannerProps) {
  const bannerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    bannerRef.current?.scrollIntoView?.({ behavior: "smooth", block: "center" });
  }, []);

  return (
    <section
      ref={bannerRef}
      aria-labelledby="win-banner-title"
      className="mx-4 my-24 rounded-2xl border-[3px] border-[rgb(65,72,62)] bg-[rgb(76,86,73)] p-5 text-[rgb(212,247,212)] shadow-[0_4px_8px_black] sm:mx-24"
    >
      <h2 id="win-banner-title" className="text-4xl font-medium sm:text-[2.5rem]">
        You win!
      </h2>
      {nextMode && (
        <>
          <p className="mt-2 mb-4 text-2xl font-medium sm:text-[2rem]">Check out the other mode</p>
          <ModeCard mode={nextMode} className="mx-auto w-[min(50vw,220px)]" />
        </>
      )}
    </section>
  );
}
