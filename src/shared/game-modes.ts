export const GAME_MODES = ["classic", "borders"] as const;

export type GameMode = (typeof GAME_MODES)[number];
