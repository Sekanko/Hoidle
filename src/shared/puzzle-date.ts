export const PUZZLE_TIME_ZONE = "Europe/Warsaw";

const PUZZLE_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const dateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: PUZZLE_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const offsetFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: PUZZLE_TIME_ZONE,
  timeZoneName: "longOffset",
});

/** Puzzle day (`YYYY-MM-DD`) in the Warsaw timezone for the given instant. */
export function getPuzzleDate(now: Date): string {
  const parts = dateFormatter.formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** Instant of Warsaw midnight that starts the given puzzle day (DST-aware). */
export function getPuzzleDayStart(puzzleDate: string): Date {
  const match = PUZZLE_DATE_PATTERN.exec(puzzleDate);
  if (!match) throw new RangeError(`Invalid puzzle date: ${puzzleDate}`);

  const [, year, month, day] = match.map(Number);
  const utcMidnight = Date.UTC(year, month - 1, day);
  const parsed = new Date(utcMidnight);
  if (parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
    throw new RangeError(`Invalid puzzle date: ${puzzleDate}`);
  }

  // Warsaw switches DST at 01:00 UTC, so the offset at UTC midnight equals the offset at local midnight.
  return new Date(utcMidnight - getOffsetMs(new Date(utcMidnight)));
}

function getOffsetMs(instant: Date): number {
  const zoneName = offsetFormatter
    .formatToParts(instant)
    .find((p) => p.type === "timeZoneName")?.value;
  const match = /GMT([+-])(\d{2}):(\d{2})/.exec(zoneName ?? "");
  if (!match) return 0;

  const [, sign, hours, minutes] = match;
  const offsetMinutes = Number(hours) * 60 + Number(minutes);
  return (sign === "-" ? -1 : 1) * offsetMinutes * 60_000;
}
