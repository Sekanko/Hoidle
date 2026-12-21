import "server-only";

// The input is already Warsaw calendar dates. Parse them as UTC day numbers
// so a 23- or 25-hour day is still exactly one step from its neighbour.
const dayNumber = (date: string) => Date.parse(date) / 86_400_000;

export function streaks(winDates: readonly string[], today: string) {
  let previous = -Infinity;
  let run = 0;
  let longest = 0;
  for (const date of [...new Set(winDates)].sort()) {
    const day = dayNumber(date);
    run = day === previous + 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }
  return { current: dayNumber(today) - previous <= 1 ? run : 0, longest };
}
