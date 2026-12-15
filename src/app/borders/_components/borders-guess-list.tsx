import type { GuessRow } from "@/features/game/stores/daily-game.store";
import { cn } from "@/lib/utils";

type BordersGuessListProps = {
  rows: readonly GuessRow[];
  /** Guess that plays the drop-in animation; `onRevealed` fires when it lands. */
  animatingSlug: string | null;
  onRevealed: () => void;
};

export function BordersGuessList({ rows, animatingSlug, onRevealed }: BordersGuessListProps) {
  return (
    <ol aria-label="Your guesses, newest first" className="flex w-full flex-col items-center pt-4">
      {rows.map((row) => {
        const animating = row.guess.slug === animatingSlug;
        return (
          <li
            key={row.guess.slug}
            data-correct={row.correct}
            onAnimationEnd={animating ? onRevealed : undefined}
            className={cn(
              "mb-4 w-full max-w-[90%] rounded p-4 font-medium shadow-[0_1px_4px_rgb(0,0,0)] sm:max-w-[max(22rem,25%)]",
              row.correct
                ? "border border-[rgb(48,53,46)] bg-[rgb(3,126,3)] text-[rgb(240,245,239)]"
                : "border border-[rgb(153,0,0)] bg-[rgb(179,0,0)] text-[rgb(255,230,230)]",
              animating &&
                "animate-drop-in opacity-0 motion-reduce:[animation-duration:1ms]",
            )}
          >
            {row.guess.name}
            <span className="sr-only">{row.correct ? " (correct)" : " (wrong)"}</span>
          </li>
        );
      })}
    </ol>
  );
}
