export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;
export const MAX_CARD_ICONS = 12;

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface IconGrid {
  columns: number;
  rows: number;
  size: number;
  cells: Rect[];
  overflow: number;
}

export interface CardLayout {
  render: Rect;
  text: Rect;
  title: { x: number; y: number; maxWidth: number; lineHeight: number; maxLines: number; size: number };
  badge: { x: number; y: number; height: number };
  grid: IconGrid;
  wordmark: { x: number; y: number };
}

const PAD = 48;
const GAP = 14;
const MAX_ICON = 124;

export function iconGrid(count: number, area: Rect, gap = GAP, maxSize = MAX_ICON): IconGrid {
  const shown = Math.min(count, MAX_CARD_ICONS);
  if (shown <= 0) return { columns: 0, rows: 0, size: 0, cells: [], overflow: 0 };
  const options = Array.from({ length: shown }, (_, at) => {
    const columns = at + 1;
    const rows = Math.ceil(shown / columns);
    const size = Math.min(
      maxSize,
      Math.floor((area.width - gap * (columns - 1)) / columns),
      Math.floor((area.height - gap * (rows - 1)) / rows),
    );
    return { columns, rows, size };
  });
  const largest = Math.max(...options.map((option) => option.size));
  const best = options
    .filter((option) => option.size >= largest * 0.9)
    .sort((a, b) => a.rows - b.rows || b.size - a.size)[0];
  const cells: Rect[] = [];
  for (let at = 0; at < shown; at++) {
    const column = at % best.columns;
    const row = Math.floor(at / best.columns);
    cells.push({
      x: area.x + column * (best.size + gap),
      y: area.y + row * (best.size + gap),
      width: best.size,
      height: best.size,
    });
  }
  return { ...best, cells, overflow: count - shown };
}

export function cardLayout(pieces: number): CardLayout {
  const render = { x: 0, y: 0, width: 560, height: CARD_HEIGHT };
  const text = { x: render.width + PAD, y: PAD, width: CARD_WIDTH - render.width - PAD * 2, height: CARD_HEIGHT - PAD * 2 };
  const titleSize = 54;
  const lineHeight = Math.round(titleSize * 1.08);
  const title = { x: text.x, y: text.y + titleSize, maxWidth: text.width, lineHeight, maxLines: 2, size: titleSize };
  const badge = { x: text.x, y: text.y + titleSize + lineHeight + 30, height: 44 };
  const gridTop = badge.y + badge.height + 28;
  const gridArea = { x: text.x, y: gridTop, width: text.width, height: CARD_HEIGHT - PAD - 46 - gridTop };
  return {
    render,
    text,
    title,
    badge,
    grid: iconGrid(pieces, gridArea),
    wordmark: { x: CARD_WIDTH - PAD, y: CARD_HEIGHT - PAD + 4 },
  };
}

function pieces(text: string): string[] {
  const parts: string[] = [];
  for (const word of text.split(/(\s+)/)) {
    if (!word) continue;
    if (/\s/.test(word)) parts.push(" ");
    else if (/[\u3000-\u9fff\uac00-\ud7af\u0e00-\u0e7f]/u.test(word)) parts.push(...Array.from(word));
    else parts.push(word);
  }
  return parts;
}

export function fitLines(
  text: string,
  measure: (value: string) => number,
  maxWidth: number,
  maxLines: number,
  ellipsis = "…",
): string[] {
  const lines: string[] = [];
  let line = "";
  for (const token of pieces(text.replace(/\s+/g, " ").trim())) {
    if (token === " " && !line) continue;
    const candidate = line + token;
    if (measure(candidate.trimEnd()) <= maxWidth) {
      line = candidate;
      continue;
    }
    if (line.trim()) {
      lines.push(line.trimEnd());
      line = "";
      if (token === " ") continue;
    }
    let rest = token;
    while (rest.length > 1 && measure(rest) > maxWidth) {
      let cut = rest.length - 1;
      while (cut > 1 && measure(rest.slice(0, cut)) > maxWidth) cut--;
      lines.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    line = rest;
  }
  if (line.trim()) lines.push(line.trimEnd());
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1];
  while (last.length > 0 && measure(last + ellipsis) > maxWidth) last = last.slice(0, -1).trimEnd();
  kept[maxLines - 1] = last + ellipsis;
  return kept;
}
