"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { GAME_MODE_META } from "@/features/game/game-mode-meta";
import { GAME_MODES, type GameMode } from "@/shared/game-modes";

import { changeModeAvailability } from "../actions";
import { secondary } from "./form";

/** Works at any time: turning a mode off does not touch the catalog, so it needs no maintenance. */
export function ModePanel({ disabledModes }: { disabledModes: readonly GameMode[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function change(mode: GameMode, enabled: boolean) {
    setError(null);
    startTransition(async () => {
      const result = await changeModeAvailability(mode, enabled);
      if (result.ok) router.refresh();
      else setError(result.message);
    });
  }

  return (
    <>
      <ul className="divide-y divide-white/10">
        {GAME_MODES.map((mode) => {
          const enabled = !disabledModes.includes(mode);
          const { label } = GAME_MODE_META[mode];
          return (
            <li key={mode} className="flex items-center justify-between gap-4 py-3">
              <div>
                <p className="font-medium">{label}</p>
                <p className={`text-sm ${enabled ? "text-green-300" : "text-amber-300"}`}>
                  {enabled ? "Available to players" : "Turned off"}
                </p>
              </div>
              <Button className={secondary} disabled={pending} onClick={() => change(mode, !enabled)}
                aria-label={`Turn ${label} ${enabled ? "off" : "on"}`}>
                {enabled ? "Turn off" : "Turn on"}
              </Button>
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" className="mt-3 rounded-lg bg-red-950/70 px-3 py-2 text-sm text-red-100">{error}</p>
      )}
    </>
  );
}
