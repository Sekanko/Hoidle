import "server-only";

import { model, models, Schema } from "mongoose";

import { GAME_MODES } from "@/shared/game-modes";

const schema = new Schema(
  {
    _id: { type: String, required: true },
    userId: { type: String, required: true },
    puzzleDate: { type: String, required: true },
    mode: { type: String, enum: GAME_MODES, required: true },
    guesses: [String],
    won: { type: Boolean, required: true },
  },
  { collection: "game_results" },
);

schema.index({ userId: 1, won: 1, puzzleDate: -1, mode: 1 });

const createModel = () => model("GameResult", schema);
export const GameResultModel =
  (models.GameResult as ReturnType<typeof createModel> | undefined) ?? createModel();
