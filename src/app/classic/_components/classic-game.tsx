"use client";

import { GuessError } from "@/features/game/components/guess-error";
import { GuessForm } from "@/features/game/components/guess-form";
import { WinBanner } from "@/features/game/components/win-banner";
import { useDailyGame } from "@/features/game/hooks/use-daily-game";
import { useClassicGameStore } from "@/features/game/stores/daily-game.store";
import type { GameMode } from "@/shared/game-modes";
import type { ClassicColumn, GuessOption } from "@/shared/guess.schema";

import { ClassicResultsTable } from "./classic-results-table";

type ClassicGameProps = {
  playerId?: string;
  columns: ClassicColumn[];
  options: GuessOption[];
  /** Catalog version this page was rendered from. */
  revision?: number;
  /** The mode offered after a win. */
  nextMode?: GameMode;
};

export function ClassicGame({ columns, options, playerId, revision = 0, nextMode }: ClassicGameProps) {
  const game = useDailyGame("classic", useClassicGameStore, revision, playerId);

  return (
    <article className="flex w-full flex-col items-center">
      <h1 className="sr-only">Classic mode</h1>
      <GuessForm
        options={options}
        excludedSlugs={game.guessedSlugs}
        disabled={!game.hydrated || game.hasWon}
        onGuess={game.submitGuess}
      />
      {game.error && <GuessError message={game.error} />}
      <ClassicResultsTable
        columns={columns}
        rows={game.rows}
        animatingSlug={game.animatingSlug}
        onRevealed={game.finishAnimation}
      />
      {game.showWinBanner && <WinBanner nextMode={nextMode} />}
    </article>
  );
}
