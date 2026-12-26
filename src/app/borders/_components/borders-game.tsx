"use client";

import { useState } from "react";

import { GuessError } from "@/features/game/components/guess-error";
import { GuessForm } from "@/features/game/components/guess-form";
import { GuessList } from "@/features/game/components/guess-list";
import { WinBanner } from "@/features/game/components/win-banner";
import { useDailyGame } from "@/features/game/hooks/use-daily-game";
import { useBordersGameStore } from "@/features/game/stores/daily-game.store";
import { clueImageUrl } from "@/shared/clue-image.schema";
import type { GameMode } from "@/shared/game-modes";
import type { GuessOption } from "@/shared/guess.schema";

// Stored silhouettes are 5600×2400; the clue is scaled to 1200 px wide.
const CLUE_WIDTH = 1200;
const CLUE_HEIGHT = 514;

type BordersGameProps = {
  playerId?: string;
  options: GuessOption[];
  /** Catalog version this page was rendered from. */
  revision?: number;
  /** The mode offered after a win. */
  nextMode?: GameMode;
};

export function BordersGame({ options, playerId, revision = 0, nextMode }: BordersGameProps) {
  const game = useDailyGame("borders", useBordersGameStore, revision, playerId);
  const [failedClue, setFailedClue] = useState<string | null>(null);
  const clueSrc = game.puzzleDate ? clueImageUrl("borders", game.puzzleDate, game.revision) : null;

  return (
    <article className="flex w-full flex-col items-center">
      <section className="mb-12 w-full max-w-[90%] rounded-[15px] border border-[rgb(38,42,37)] bg-[rgb(51,56,49)] p-4 text-white shadow-[0_4px_8px_rgb(0,0,0)] brightness-[.85] md:max-w-[50%]">
        <h1 className="mb-2 text-[2rem] font-medium sm:text-[2.5rem]">Guess the border!</h1>
        <div className="mx-auto mb-4 aspect-[1200/514] w-[95%] overflow-hidden rounded-[3px] bg-white">
          {clueSrc && failedClue !== clueSrc && (
            // A plain <img>: the next/image optimizer would keep the daily clue in its shared cache.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={clueSrc}
              alt="Outline of today's country"
              width={CLUE_WIDTH}
              height={CLUE_HEIGHT}
              fetchPriority="high"
              onError={() => setFailedClue(clueSrc)}
              className="h-full w-full object-contain"
            />
          )}
          {clueSrc && failedClue === clueSrc && (
            <p role="alert" className="flex h-full items-center justify-center p-4 text-black">
              Couldn&apos;t load today&apos;s border. Please refresh the page.
            </p>
          )}
        </div>
      </section>

      <GuessForm
        options={options}
        excludedSlugs={game.guessedSlugs}
        disabled={!game.hydrated || game.hasWon}
        onGuess={game.submitGuess}
      />
      {game.error && <GuessError message={game.error} />}
      <GuessList
        rows={game.rows}
        animatingSlug={game.animatingSlug}
        onRevealed={game.finishAnimation}
      />
      {game.showWinBanner && <WinBanner nextMode={nextMode} />}
    </article>
  );
}
