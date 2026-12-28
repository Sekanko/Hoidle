import { Wrench } from "lucide-react";
import Link from "next/link";

import type { GameMode } from "@/shared/game-modes";

import { GAME_MODE_META } from "../game-mode-meta";

function GameNotice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section
      role="status"
      className="mx-4 my-8 flex max-w-xl flex-col items-center rounded-[15px] border border-black/40 bg-[#333831] p-8 text-center text-white shadow-[0_4px_8px_black]"
    >
      <Wrench aria-hidden className="size-10 text-[#d9c698]" />
      <h1 className="mt-4 text-3xl font-semibold">{title}</h1>
      <p className="mt-3 text-white/80">{children}</p>
    </section>
  );
}

export function MaintenanceNotice() {
  return (
    <GameNotice title="Maintenance in progress">
      We&apos;re updating the country catalog. The game will be back shortly.
    </GameNotice>
  );
}

export function ModeDisabledNotice({ mode }: { mode: GameMode }) {
  return (
    <GameNotice title={`${GAME_MODE_META[mode].label} mode is unavailable`}>
      This mode is turned off for now.{" "}
      <Link href="/" className="text-white underline underline-offset-4">See all modes</Link>
    </GameNotice>
  );
}
