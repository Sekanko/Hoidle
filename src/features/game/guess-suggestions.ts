import type { GuessOption } from "@/shared/guess.schema";

/**
 * Matches the query against the start of any word in the name, ignoring case, spaces and
 * diacritics, so "reich" finds "German Reich" and "germanr" finds it too.
 */
export function filterSuggestions(
  query: string,
  options: readonly GuessOption[],
  excludedSlugs: ReadonlySet<string>,
): GuessOption[] {
  const needle = normalize(query).replace(/\s+/g, "");
  if (!needle) return [];

  return options.filter(
    (option) => !excludedSlugs.has(option.slug) && matchesWordStart(option.name, needle),
  );
}

function matchesWordStart(name: string, needle: string): boolean {
  const words = normalize(name).split(/\s+/).filter(Boolean);
  return words.some((_, index) => words.slice(index).join("").startsWith(needle));
}

function normalize(text: string): string {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim();
}
