import type { Metadata } from "next";
import { connection } from "next/server";

import { MaintenanceNotice, ModeDisabledNotice } from "@/features/game/components/game-notice";
import { getCurrentUser } from "@/server/auth/current-user";
import { getCatalogState } from "@/server/db/repositories/catalog-state.repository";
import { getGuessOptions } from "@/server/services/game-catalog.service";

import { BordersGame } from "./_components/borders-game";

export const metadata: Metadata = {
  title: "Borders | Hoidle",
};

export default async function BordersPage() {
  // The catalog lives in MongoDB, so it is read per request (served from the runtime
  // 'use cache' entry) instead of during `next build`.
  await connection();
  const { maintenance, revision, disabledModes } = await getCatalogState();
  if (maintenance) return <MaintenanceNotice />;
  if (disabledModes.includes("borders")) return <ModeDisabledNotice mode="borders" />;

  const [options, user] = await Promise.all([getGuessOptions(), getCurrentUser()]);

  return (
    <BordersGame
      key={user?.id}
      options={options}
      playerId={user?.id}
      revision={revision}
      nextMode={disabledModes.includes("classic") ? undefined : "classic"}
    />
  );
}
