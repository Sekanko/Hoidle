import { Flame, Settings2, Trophy, UserRound } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { GAME_MODE_META } from "@/features/game/game-mode-meta";
import { requireUser } from "@/server/auth/current-user";
import { listWins } from "@/server/db/repositories/results.repository";
import { streaks } from "@/server/services/streaks";
import { isAllowedAvatarUrl } from "@/shared/avatar-url";
import { getPuzzleDate } from "@/shared/puzzle-date";

export const metadata = { title: "Profile | Hoidle" };

export default async function ProfilePage() {
  const user = await requireUser();
  const wins = await listWins(user.id);
  const { current, longest } = streaks(wins.map((win) => win.puzzleDate), getPuzzleDate(new Date()));

  return (
    <section className="mb-12 w-full max-w-2xl rounded-[15px] border border-black/30 bg-[#333831] p-4 text-left text-white shadow-[0_4px_8px_black] sm:p-7">
      <header className="flex flex-wrap items-center gap-4">
        {isAllowedAvatarUrl(user.image) ? (
          <Image src={user.image} alt="" width={56} height={56} className="rounded-full" />
        ) : (
          <UserRound aria-hidden className="size-14 rounded-full bg-black/25 p-3" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold tracking-widest text-white/70 uppercase">Profile</p>
          <h1 className="truncate text-2xl font-medium">{user.name ?? "Player"}</h1>
        </div>
        {user.isAdmin && (
          <Link href="/admin" prefetch={false} className={buttonVariants({ variant: "secondary", size: "lg" })}>
            <Settings2 aria-hidden /> Admin panel
          </Link>
        )}
      </header>

      <dl className="mt-6 grid grid-cols-2 gap-3">
        {[
          { label: "Current streak", value: current, Icon: Flame },
          { label: "Longest streak", value: longest, Icon: Trophy },
        ].map(({ label, value, Icon }) => (
          <div key={label} className="rounded-lg border border-white/10 bg-black/25 p-3 sm:p-5">
            <dt className="flex items-center gap-2 text-sm text-white/85">
              <Icon aria-hidden className="size-5 shrink-0 text-amber-300" />
              {label}
            </dt>
            <dd className="mt-2 text-white/75">
              <strong className="text-3xl font-semibold text-white tabular-nums">{value}</strong>{" "}
              {value === 1 ? "day" : "days"}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm text-white/70">
        Win either mode each day to keep your streak. Days reset at midnight in Warsaw.
      </p>

      <h2 className="mt-8 mb-3 text-xl font-medium">Win history</h2>
      {wins.length === 0 ? (
        <p className="rounded-lg bg-black/20 p-4 text-center">
          No wins yet. <Link href="/" className="underline underline-offset-4">Play today’s game</Link>
        </p>
      ) : (
        <div className="max-h-96 overflow-auto rounded-lg bg-black/20">
          <table className="w-full text-sm tabular-nums sm:text-base">
            <thead className="sticky top-0 bg-[#20241f] text-white/80">
              <tr>
                <th className="p-3">Date</th>
                <th className="py-3">Mode</th>
                <th className="p-3 text-right">Attempts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {wins.map(({ puzzleDate, mode, attempts }) => (
                <tr key={`${puzzleDate}:${mode}`}>
                  <td className="p-3"><time dateTime={puzzleDate}>{puzzleDate}</time></td>
                  <td>{GAME_MODE_META[mode].label}</td>
                  <td className="p-3 text-right font-semibold">{attempts}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
