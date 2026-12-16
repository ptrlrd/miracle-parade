import { describe, expect, it } from "vitest";
import {
  CELL_BASE,
  LEVEL_CARD_FOOTER,
  LEVEL_CARD_GAP,
  LEVEL_CARD_HEADER,
  LEVEL_CARD_PAD,
  LEVEL_CARD_WIDTH,
  PART_LINE,
  cellHeight,
  flowChips,
  levelCardLayout,
} from "./level-card-layout";

describe("level share card layout", () => {
  it("gives a dish room for one to three lines of ingredients", () => {
    expect(cellHeight(0)).toBe(CELL_BASE + PART_LINE);
    expect(cellHeight(2)).toBe(CELL_BASE + 2 * PART_LINE);
    expect(cellHeight(9)).toBe(CELL_BASE + 3 * PART_LINE);
  });

  it("lays dishes out in two columns and sizes each row to its taller dish", () => {
    const layout = levelCardLayout([1, 2, 1]);
    const top = LEVEL_CARD_PAD + LEVEL_CARD_HEADER;
    expect(layout.width).toBe(LEVEL_CARD_WIDTH);
    expect(layout.cells.map((cell) => [cell.x, cell.y, cell.height])).toEqual([
      [LEVEL_CARD_PAD, top, cellHeight(2)],
      [LEVEL_CARD_PAD + layout.cells[0].width + LEVEL_CARD_GAP, top, cellHeight(2)],
      [LEVEL_CARD_PAD, top + cellHeight(2) + LEVEL_CARD_GAP, cellHeight(1)],
    ]);
    expect(layout.cells[1].x + layout.cells[1].width).toBe(LEVEL_CARD_WIDTH - LEVEL_CARD_PAD);
    expect(layout.height).toBe(top + cellHeight(2) + LEVEL_CARD_GAP + cellHeight(1) + LEVEL_CARD_FOOTER);
  });

  it("keeps the header and footer for an empty level", () => {
    expect(levelCardLayout([])).toEqual({
      width: LEVEL_CARD_WIDTH,
      height: LEVEL_CARD_PAD + LEVEL_CARD_HEADER + LEVEL_CARD_FOOTER,
      cells: [],
    });
  });

  it("flows ingredient chips onto lines and keeps room for a count of the rest", () => {
    const more = () => 30;
    expect(flowChips([40, 40, 40], 100, 10, 3, more)).toEqual({
      spots: [
        { index: 0, line: 0, x: 0, width: 40 },
        { index: 1, line: 0, x: 50, width: 40 },
        { index: 2, line: 1, x: 0, width: 40 },
      ],
      lines: 2,
      hidden: 0,
    });
    expect(flowChips([60, 60, 60], 100, 10, 2, more)).toEqual({
      spots: [
        { index: 0, line: 0, x: 0, width: 60 },
        { index: 1, line: 1, x: 0, width: 60 },
      ],
      lines: 2,
      hidden: 1,
    });
    expect(flowChips([60, 70, 60], 100, 10, 2, more)).toEqual({
      spots: [{ index: 0, line: 0, x: 0, width: 60 }],
      lines: 1,
      hidden: 2,
    });
    expect(flowChips([500], 100, 10, 1, more).spots[0].width).toBe(100);
    expect(flowChips([], 100, 10, 1, more)).toEqual({ spots: [], lines: 1, hidden: 0 });
  });
});
