import { connection } from "next/server";

import { ModeCard } from "@/features/game/components/mode-card";
import { getCatalogState } from "@/server/db/repositories/catalog-state.repository";
import { GAME_MODES, type GameMode } from "@/shared/game-modes";

export async function CurrentModeList() {
  await connection();
  // The mode pages enforce this themselves, so the home page still works when the database does not.
  const disabledModes = await getCatalogState().then((state) => state.disabledModes, (error: unknown) => {
    console.error("Could not read the available modes", error);
    return [];
  });
  return <ModeList disabledModes={disabledModes} />;
}

export function ModeList({ disabledModes }: { disabledModes: readonly GameMode[] }) {
  return (
    <ul className="flex flex-wrap justify-center gap-x-[10vw] gap-y-8 pt-2 md:gap-x-68">
      {GAME_MODES.map((mode) => (
        <li key={mode} className="w-[min(40vw,170px)]">
          <ModeCard mode={mode} disabled={disabledModes.includes(mode)} />
        </li>
      ))}
    </ul>
  );
}
