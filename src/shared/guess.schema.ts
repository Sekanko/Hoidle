export const COMPARISON_RESULTS = ["exact", "partial", "higher", "lower", "miss"] as const;

/** `higher` / `lower` describe the target relative to the guess: `higher` means the answer is greater. */
export type ComparisonResult = (typeof COMPARISON_RESULTS)[number];
