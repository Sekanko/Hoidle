import "server-only";

import type { GameMode } from "@/shared/game-modes";
import type { GuessResponse } from "@/shared/guess.schema";

import { connectToDatabase } from "../connection";
import { GameResultModel } from "../models/game-result.model";

export type Win = { puzzleDate: string; mode: GameMode; attempts: number };

export async function recordGuess(
  userId: string,
  mode: GameMode,
  { puzzleDate, correct, guess }: Pick<GuessResponse, "puzzleDate" | "correct" | "guess">,
) {
  await connectToDatabase();
  // One atomic write per attempt. Both expressions see the previous `won`
  // value, so the winning country is included and all subsequent guesses are ignored.
  await GameResultModel.updateOne(
    { _id: `${userId}:${puzzleDate}:${mode}` },
    [
      {
        $set: {
          userId: { $literal: userId },
          mode,
          puzzleDate,
          guesses: {
            $cond: [
              "$won",
              "$guesses",
              { $setUnion: [{ $ifNull: ["$guesses", []] }, [guess.slug]] },
            ],
          },
          won: { $or: ["$won", correct] },
        },
      },
    ],
    { upsert: true, updatePipeline: true },
  );
}

export async function deleteResultsOfUser(userId: string): Promise<void> {
  await connectToDatabase();
  await GameResultModel.deleteMany({ userId });
}

export async function listWins(userId: string): Promise<Win[]> {
  await connectToDatabase();
  return GameResultModel.aggregate<Win>([
    { $match: { userId, won: true } },
    { $sort: { puzzleDate: -1, mode: 1 } },
    { $project: { _id: 0, puzzleDate: 1, mode: 1, attempts: { $size: "$guesses" } } },
  ]);
}
