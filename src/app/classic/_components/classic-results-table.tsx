import type { CSSProperties } from "react";

import { formatAttributeValue, valueTextClass } from "@/features/game/attribute-format";
import { GuessList } from "@/features/game/components/guess-list";
import type { GuessRow } from "@/features/game/stores/daily-game.store";
import { cn } from "@/lib/utils";
import type { ClassicColumn, ComparisonResult } from "@/shared/guess.schema";

const CELL_STAGGER_MS = 200;

const RESULT_STYLES: Record<ComparisonResult, string> = {
  exact: "bg-[rgb(38,144,38)]",
  partial: "bg-[rgb(249,162,1)]",
  higher: "bg-[rgb(217,46,46)]",
  lower: "bg-[rgb(217,46,46)]",
  miss: "bg-[rgb(217,46,46)]",
};

const RESULT_LABELS: Record<ComparisonResult, string> = {
  exact: "correct",
  partial: "partially correct",
  higher: "wrong, the answer is higher",
  lower: "wrong, the answer is lower",
  miss: "wrong",
};

type ClassicResultsTableProps = {
  columns: readonly ClassicColumn[];
  rows: readonly GuessRow[];
  /** Row that plays the drop-in animation; `onRevealed` fires when its last cell lands. */
  animatingSlug: string | null;
  onRevealed: () => void;
};

export function ClassicResultsTable({
  columns,
  rows,
  animatingSlug,
  onRevealed,
}: ClassicResultsTableProps) {
  if (!columns.length) {
    return <GuessList rows={rows} animatingSlug={animatingSlug} onRevealed={onRevealed} />;
  }

  return (
    <div className="mt-8 max-w-[90%] overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <table className="w-full max-w-[82rem] min-w-[60rem] table-fixed border-separate border-spacing-2.5">
        <caption className="sr-only">Your guesses, newest first</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className="rounded-md border border-b-[3px] border-black/50 border-b-[#0f1112] bg-[linear-gradient(180deg,#2a2f33_0%,#1f2326_100%)] px-1 py-2 font-semibold text-[#f5f5e8] shadow-[inset_0_1px_0_rgba(255,255,255,0.05),inset_0_-8px_12px_rgba(0,0,0,0.35),0_2px_6px_rgba(0,0,0,0.4)] [text-shadow:0_1px_0_rgba(0,0,0,0.6)]"
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const animating = row.guess.slug === animatingSlug;
            return (
              <tr key={row.guess.slug} aria-label={row.guess.name}>
                {columns.map((column, index) => (
                  <ResultCell
                    key={column.key}
                    row={row}
                    column={column}
                    animationDelayMs={animating ? index * CELL_STAGGER_MS : null}
                    onAnimationEnd={animating && index === columns.length - 1 ? onRevealed : undefined}
                  />
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

type ResultCellProps = {
  row: GuessRow;
  column: ClassicColumn;
  animationDelayMs: number | null;
  onAnimationEnd?: () => void;
};

function ResultCell({ row, column, animationDelayMs, onAnimationEnd }: ResultCellProps) {
  const result = row.results[column.key];
  const text = formatAttributeValue(row.guess.values[column.key]);
  const animating = animationDelayMs !== null;

  return (
    <td
      data-result={result ?? "unknown"}
      onAnimationEnd={onAnimationEnd}
      style={animating ? ({ "--drop-delay": `${animationDelayMs}ms` } as CSSProperties) : undefined}
      className={cn(
        "rounded-[0.3rem] border border-black shadow-[0_4px_8px_0_rgba(0,0,0,0.6)]",
        result ? RESULT_STYLES[result] : "bg-neutral-600",
        animating &&
          "animate-drop-in opacity-0 [animation-delay:var(--drop-delay)] motion-reduce:[animation-delay:0ms] motion-reduce:[animation-duration:1ms]",
      )}
    >
      <div className="flex min-h-20 flex-col items-center justify-center px-1">
        <span className={cn("w-full break-words text-white", valueTextClass(text))}>
          {text}
          {(result === "higher" || result === "lower") && (
            <span
              aria-hidden
              className={cn(
                "ml-1 inline-block text-[0.8em] text-[rgb(150,20,20)]",
                result === "lower" && "rotate-180",
              )}
            >
              ▲
            </span>
          )}
        </span>
        {result && <span className="sr-only">{`(${RESULT_LABELS[result]})`}</span>}
      </div>
    </td>
  );
}
