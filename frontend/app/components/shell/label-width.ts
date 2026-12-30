const CHAR_WIDTHS: readonly [RegExp, number][] = [
  [/\p{Script=Thai}/u, 0],
  [/\p{Script=Cyrillic}/u, 7.8],
  [/[\p{Script=Hiragana}\p{Script=Katakana}ー]/u, 10],
  [/[\p{Script=Han}\p{Script=Hangul}]/u, 13],
];
const LATIN_WIDTH = 6.6;
const COLUMN_WIDTH = 82;
const ROOT_FONT_SIZE = 16;

function lineWidth(text: string): number {
  return [...text].reduce(
    (sum, char) => sum + (CHAR_WIDTHS.find(([script]) => script.test(char))?.[1] ?? LATIN_WIDTH),
    0,
  );
}

function twoLineWidth(label: string): number {
  const breaks = [...label.matchAll(/[\s\u200b-]/g)].map((found) => found.index + 1);
  return Math.min(
    lineWidth(label),
    ...breaks.map((at) => Math.max(lineWidth(label.slice(0, at).trimEnd()), lineWidth(label.slice(at)))),
  );
}

export function wideLabel(label: string): { minWidth: string } | undefined {
  const width = twoLineWidth(label);
  return width > COLUMN_WIDTH ? { minWidth: `${(width / ROOT_FONT_SIZE).toFixed(2)}rem` } : undefined;
}
