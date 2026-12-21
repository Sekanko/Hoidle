import type { Metadata } from "next";
import { connection } from "next/server";

import { getCurrentUser } from "@/server/auth/current-user";
import { getClassicColumns, getGuessOptions } from "@/server/services/game-catalog.service";

import { ClassicGame } from "./_components/classic-game";

export const metadata: Metadata = {
  title: "Classic | Hoidle",
};

export default async function ClassicPage() {
  // The catalog lives in MongoDB, so it is read per request (served from the runtime
  // 'use cache' entry) instead of during `next build`.
  await connection();
  const [columns, options, user] = await Promise.all([
    getClassicColumns(), getGuessOptions(), getCurrentUser(),
  ]);

  return <ClassicGame key={user?.id} columns={columns} options={options} playerId={user?.id} />;
}
