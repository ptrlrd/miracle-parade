import { describe, expect, it } from "vitest";
import { CARD_HEIGHT, CARD_WIDTH, cardLayout, fitLines, iconGrid, MAX_CARD_ICONS } from "./share-card-layout";

const measure = (text: string) => text.length * 10;

describe("iconGrid", () => {
  const area = { x: 10, y: 20, width: 500, height: 260 };

  it("fits every icon inside the area at the largest size", () => {
    for (let count = 1; count <= MAX_CARD_ICONS; count++) {
      const grid = iconGrid(count, area);
      expect(grid.cells).toHaveLength(count);
      for (const cell of grid.cells) {
        expect(cell.x).toBeGreaterThanOrEqual(area.x);
        expect(cell.y).toBeGreaterThanOrEqual(area.y);
        expect(cell.x + cell.width).toBeLessThanOrEqual(area.x + area.width);
        expect(cell.y + cell.height).toBeLessThanOrEqual(area.y + area.height);
      }
    }
    expect(iconGrid(4, area)).toMatchObject({ columns: 4, rows: 1, size: 114 });
  });

  it("counts the icons that do not fit and handles none", () => {
    expect(iconGrid(15, area).overflow).toBe(15 - MAX_CARD_ICONS);
    expect(iconGrid(0, area)).toEqual({ columns: 0, rows: 0, size: 0, cells: [], overflow: 0 });
  });
});

describe("cardLayout", () => {
  it("keeps every block inside the 1200 by 630 card", () => {
    const layout = cardLayout(7);
    expect(layout.render.width + layout.text.width).toBeLessThan(CARD_WIDTH);
    for (const cell of layout.grid.cells) {
      expect(cell.x + cell.width).toBeLessThanOrEqual(CARD_WIDTH);
      expect(cell.y + cell.height).toBeLessThan(layout.wordmark.y);
    }
    expect(layout.wordmark.y).toBeLessThanOrEqual(CARD_HEIGHT);
  });
});

describe("fitLines", () => {
  it("wraps by words and adds an ellipsis when it runs out of lines", () => {
    expect(fitLines("Blossoming Gardenia", measure, 120, 2)).toEqual(["Blossoming", "Gardenia"]);
    expect(fitLines("one two three four five six", measure, 90, 2)).toEqual(["one two", "three…"]);
    expect(fitLines("short", measure, 200, 2)).toEqual(["short"]);
  });

  it("breaks long words and scripts without spaces", () => {
    expect(fitLines("Supercalifragilistic", measure, 80, 3)).toEqual(["Supercal", "ifragili", "stic"]);
    expect(fitLines("花咲くクチナシの服", measure, 40, 2)).toEqual(["花咲くク", "チナシ…"]);
  });
});
