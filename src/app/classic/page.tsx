import type { Metadata } from "next";
import { connection } from "next/server";

import { MaintenanceNotice, ModeDisabledNotice } from "@/features/game/components/game-notice";
import { getCurrentUser } from "@/server/auth/current-user";
import { getCatalogState } from "@/server/db/repositories/catalog-state.repository";
import { getClassicColumns, getGuessOptions } from "@/server/services/game-catalog.service";

import { ClassicGame } from "./_components/classic-game";

export const metadata: Metadata = {
  title: "Classic | Hoidle",
};

export default async function ClassicPage() {
  // The catalog lives in MongoDB, so it is read per request (served from the runtime
  // 'use cache' entry) instead of during `next build`.
  await connection();
  const { maintenance, revision, disabledModes } = await getCatalogState();
  if (maintenance) return <MaintenanceNotice />;
  if (disabledModes.includes("classic")) return <ModeDisabledNotice mode="classic" />;

  const [columns, options, user] = await Promise.all([
    getClassicColumns(), getGuessOptions(), getCurrentUser(),
  ]);

  return (
    <ClassicGame
      key={user?.id}
      columns={columns}
      options={options}
      playerId={user?.id}
      revision={revision}
      nextMode={disabledModes.includes("borders") ? undefined : "borders"}
    />
  );
}
