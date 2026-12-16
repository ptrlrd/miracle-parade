import { gameTime, type TimelineRange } from "@/lib/game-events";

const HALF_DAY = 43_200_000;

export interface BirthdayEntry {
  slug: string;
  name: string;
  month: number;
  day: number;
}

export interface BirthdayMark extends BirthdayEntry {
  key: string;
  at: number;
}

const twoDigits = (value: number) => String(value).padStart(2, "0");

export function birthdayMarks(
  birthdays: readonly BirthdayEntry[],
  range: TimelineRange,
): BirthdayMark[] {
  const firstYear = new Date(range.from).getUTCFullYear();
  const lastYear = new Date(range.to).getUTCFullYear();
  const marks: BirthdayMark[] = [];
  for (let year = firstYear; year <= lastYear; year += 1) {
    for (const entry of birthdays) {
      const date = new Date(Date.UTC(year, entry.month - 1, entry.day));
      const iso = `${date.getUTCFullYear()}-${twoDigits(date.getUTCMonth() + 1)}-${twoDigits(date.getUTCDate())}`;
      const start = gameTime(iso);
      if (start === null) continue;
      const at = start + HALF_DAY;
      if (at >= range.from && at <= range.to) marks.push({ ...entry, key: `${entry.slug}:${year}`, at });
    }
  }
  return marks.sort((a, b) => a.at - b.at || a.name.localeCompare(b.name));
}

export function packLabels(
  spans: readonly { start: number; width: number }[],
  rows: number,
): number[] {
  const ends: number[] = Array.from({ length: rows }, () => -Infinity);
  return spans.map(({ start, width }) => {
    const row = ends.findIndex((end) => end <= start);
    if (row === -1) return -1;
    ends[row] = start + width;
    return row;
  });
}
