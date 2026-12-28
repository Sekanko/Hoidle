import "server-only";

import { isMissingValue } from "@/shared/admin.schema";
import type { AttributeDefinition } from "@/shared/game-config.schema";
import type { ComparisonResult } from "@/shared/guess.schema";

export type ComparableEntity = {
  slug: string;
  attributes: Record<string, unknown>;
};

export type GuessEvaluation = {
  correct: boolean;
  results: Record<string, ComparisonResult>;
};

/**
 * Compares a guess with the target using only currently defined attributes.
 * Incomplete data never breaks a guess: two missing values are equal, a one-sided gap is a `miss`.
 */
export function evaluateGuess(
  definitions: readonly AttributeDefinition[],
  guess: ComparableEntity,
  target: ComparableEntity,
): GuessEvaluation {
  const correct = guess.slug === target.slug;
  const results: Record<string, ComparisonResult> = {};
  for (const definition of definitions) {
    // The right country matches itself, even where its stored value is malformed.
    results[definition.key] = correct ? "exact" : compareAttribute(
      definition,
      guess.attributes[definition.key],
      target.attributes[definition.key],
    );
  }
  return { correct, results };
}

export function compareAttribute(
  definition: AttributeDefinition,
  guessValue: unknown,
  targetValue: unknown,
): ComparisonResult {
  // Both show the same "—" to the player, so marking them as different would be misleading.
  if (isMissingValue(guessValue) && isMissingValue(targetValue)) return "exact";
  switch (definition.type) {
    case "exact":
      return compareScalar(guessValue, targetValue, isString);
    case "boolean":
      return compareScalar(guessValue, targetValue, isBoolean);
    case "number":
      return compareNumber(guessValue, targetValue);
    case "array":
      return compareArray(guessValue, targetValue);
  }
}

function compareScalar<T>(
  guessValue: unknown,
  targetValue: unknown,
  isValid: (value: unknown) => value is T,
): ComparisonResult {
  if (!isValid(guessValue) || !isValid(targetValue)) return "miss";
  return guessValue === targetValue ? "exact" : "miss";
}

function compareNumber(guessValue: unknown, targetValue: unknown): ComparisonResult {
  if (!isFiniteNumber(guessValue) || !isFiniteNumber(targetValue)) return "miss";
  if (guessValue === targetValue) return "exact";
  return targetValue > guessValue ? "higher" : "lower";
}

function compareArray(guessValue: unknown, targetValue: unknown): ComparisonResult {
  if (!isStringArray(guessValue) || !isStringArray(targetValue)) return "miss";

  const guessSet = new Set(guessValue);
  const targetSet = new Set(targetValue);
  const shared = [...guessSet].filter((item) => targetSet.has(item)).length;

  if (shared === guessSet.size && shared === targetSet.size) return "exact";
  return shared > 0 ? "partial" : "miss";
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isString);
}
