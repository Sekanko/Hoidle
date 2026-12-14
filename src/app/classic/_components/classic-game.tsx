"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { GuessForm } from "@/features/game/components/guess-form";
import { WinBanner } from "@/features/game/components/win-banner";
import { postGuess } from "@/features/game/post-guess";
import { selectHasWon, useClassicGameStore } from "@/features/game/stores/classic-game.store";
import type { ClassicColumn, GuessOption } from "@/shared/guess.schema";
import { getPuzzleDate } from "@/shared/puzzle-date";

import { ClassicResultsTable } from "./classic-results-table";

type ClassicGameProps = {
  columns: ClassicColumn[];
  options: GuessOption[];
};

export function ClassicGame({ columns, options }: ClassicGameProps) {
  const rows = useClassicGameStore((state) => state.rows);
  const hasWon = useClassicGameStore(selectHasWon);
  const addGuess = useClassicGameStore((state) => state.addGuess);

  const [hydrated, setHydrated] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [animatingSlug, setAnimatingSlug] = useState<string | null>(null);

  useEffect(() => {
    const syncDay = () =>
      useClassicGameStore.getState().syncPuzzleDate(getPuzzleDate(new Date()));

    let active = true;
    void Promise.resolve(useClassicGameStore.persist.rehydrate()).then(() => {
      if (!active) return;
      syncDay();
      setHydrated(true);
    });

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") syncDay();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const guessedSlugs = useMemo(() => new Set(rows.map((row) => row.guess.slug)), [rows]);

  const handleGuess = async (option: GuessOption) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setError(null);
    const result = await postGuess({ mode: "classic", slug: option.slug });
    inFlight.current = false;

    if (!result.ok) {
      setError(result.message);
      return;
    }
    setAnimatingSlug(result.response.guess.slug);
    addGuess(result.response);
  };

  return (
    <article className="flex w-full flex-col items-center">
      <h1 className="sr-only">Classic mode</h1>
      <GuessForm
        options={options}
        excludedSlugs={guessedSlugs}
        disabled={!hydrated || hasWon}
        onGuess={handleGuess}
      />
      {error && (
        <p role="alert" className="mt-4 rounded-md bg-black/60 px-4 py-2 text-white">
          {error}
        </p>
      )}
      <ClassicResultsTable
        columns={columns}
        rows={rows}
        animatingSlug={animatingSlug}
        onRevealed={() => setAnimatingSlug(null)}
      />
      {hasWon && animatingSlug === null && <WinBanner nextMode="borders" />}
    </article>
  );
}
