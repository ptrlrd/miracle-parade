export const LEVEL_CARD_WIDTH = 1200;
export const LEVEL_CARD_PAD = 48;
export const LEVEL_CARD_HEADER = 232;
export const LEVEL_CARD_FOOTER = 92;
export const LEVEL_CARD_GAP = 16;
export const LEVEL_CARD_COLUMNS = 2;
export const PART_LINE = 40;
export const CELL_BASE = 124;
export const MAX_PART_LINES = 3;

export interface CellRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LevelCardLayout {
  width: number;
  height: number;
  cells: CellRect[];
}

export function cellHeight(partLines: number): number {
  return CELL_BASE + Math.min(MAX_PART_LINES, Math.max(1, partLines)) * PART_LINE;
}

export function levelCardLayout(partLines: readonly number[]): LevelCardLayout {
  const inner = LEVEL_CARD_WIDTH - LEVEL_CARD_PAD * 2;
  const width = (inner - LEVEL_CARD_GAP * (LEVEL_CARD_COLUMNS - 1)) / LEVEL_CARD_COLUMNS;
  const cells: CellRect[] = [];
  let y = LEVEL_CARD_PAD + LEVEL_CARD_HEADER;
  for (let start = 0; start < partLines.length; start += LEVEL_CARD_COLUMNS) {
    const row = partLines.slice(start, start + LEVEL_CARD_COLUMNS);
    const height = Math.max(...row.map(cellHeight));
    row.forEach((_, column) => {
      cells.push({ x: LEVEL_CARD_PAD + column * (width + LEVEL_CARD_GAP), y, width, height });
    });
    y += height + LEVEL_CARD_GAP;
  }
  const bottom = cells.length > 0 ? y - LEVEL_CARD_GAP : y;
  return { width: LEVEL_CARD_WIDTH, height: bottom + LEVEL_CARD_FOOTER, cells };
}

export interface ChipSpot {
  index: number;
  line: number;
  x: number;
  width: number;
}

export interface ChipFlow {
  spots: ChipSpot[];
  lines: number;
  hidden: number;
}

export function flowChips(
  widths: readonly number[],
  room: number,
  gap: number,
  maxLines: number,
  moreWidth: (hidden: number) => number,
): ChipFlow {
  const spots: ChipSpot[] = [];
  let line = 0;
  let x = 0;
  for (let index = 0; index < widths.length; index++) {
    const width = Math.min(widths[index], room);
    if (x > 0 && x + width > room) {
      line += 1;
      x = 0;
    }
    if (line >= maxLines) break;
    spots.push({ index, line, x, width });
    x += width + gap;
  }
  let hidden = widths.length - spots.length;
  while (hidden > 0 && spots.length > 0) {
    const last = spots[spots.length - 1];
    if (last.x + last.width + gap + moreWidth(hidden) <= room) break;
    spots.pop();
    hidden += 1;
  }
  return { spots, lines: spots.length > 0 ? spots[spots.length - 1].line + 1 : 1, hidden };
}
