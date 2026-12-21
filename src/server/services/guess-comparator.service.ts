import "server-only";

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
 * Missing or malformed values compare as `miss` so incomplete data never breaks a guess.
 */
export function evaluateGuess(
  definitions: readonly AttributeDefinition[],
  guess: ComparableEntity,
  target: ComparableEntity,
): GuessEvaluation {
  const results: Record<string, ComparisonResult> = {};
  for (const definition of definitions) {
    results[definition.key] = compareAttribute(
      definition,
      guess.attributes[definition.key],
      target.attributes[definition.key],
    );
  }
  return { correct: guess.slug === target.slug, results };
}

export function compareAttribute(
  definition: AttributeDefinition,
  guessValue: unknown,
  targetValue: unknown,
): ComparisonResult {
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
