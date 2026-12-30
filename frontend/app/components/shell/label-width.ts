const PHONE_COLUMNS = 4;
const WIDE_COLUMNS = 7;
const WIDE_FROM = 560;
const CELL_EDGES = 3;
const THAI = /\p{Script=Thai}/u;

export type Measure = (text: string) => number;

function breakPoints(label: string): number[] {
  if (THAI.test(label)) {
    return [...new Intl.Segmenter("th", { granularity: "word" }).segment(label)].map((word) => word.index).slice(1);
  }
  return [...label.matchAll(/[\s\u200b-]/g)].map((found) => found.index + 1);
}

export function twoLineWidth(label: string, measure: Measure): number {
  return Math.min(
    measure(label),
    ...breakPoints(label).map((at) => Math.max(measure(label.slice(0, at).trimEnd()), measure(label.slice(at)))),
  );
}

export function columnsFor(width: number, widest: number): number {
  const most = width >= WIDE_FROM ? WIDE_COLUMNS : PHONE_COLUMNS;
  return Math.max(1, Math.min(most, Math.floor(width / (widest + CELL_EDGES))));
}

export function fittingColumns(list: HTMLElement): number {
  const labels = [...list.querySelectorAll<HTMLElement>("[data-app-label]")];
  const context = document.createElement("canvas").getContext("2d");
  if (labels.length === 0 || !context) return PHONE_COLUMNS;
  const style = getComputedStyle(labels[0]);
  const spacing = Number.parseFloat(style.letterSpacing) || 0;
  context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const measure: Measure = (text) => context.measureText(text).width + spacing * [...text].length;
  return columnsFor(list.clientWidth, Math.max(...labels.map((label) => twoLineWidth(label.textContent, measure))));
}
