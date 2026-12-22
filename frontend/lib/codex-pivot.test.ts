import { describe, expect, it } from "vitest";
import { pivotCodexScores } from "./codex-pivot";
import type { DataSection } from "./data-tables";

const categories = ["Fish", "Insects", "Shore-dwellers"];

function section(): DataSection {
  const rows = categories.flatMap((name) =>
    [0, 1, 2, 3].flatMap((rarity) =>
      [1, 2, 3].map((stars) => ({
        category: { eng: name },
        rarity,
        stars,
        score: rarity * 100 + stars * 10 + categories.indexOf(name),
      })),
    ),
  );
  return {
    id: "codex-scores",
    title: { eng: "Codex star scores" },
    columns: [
      { key: "category", label: { eng: "Category" }, type: "text" },
      { key: "rarity", label: { eng: "Rarity" }, type: "number" },
      { key: "stars", label: { eng: "Stars" }, type: "number" },
      { key: "score", label: { eng: "Codex score" }, type: "number" },
    ],
    rows,
  };
}

describe("pivotCodexScores", () => {
  it("turns 36 rows into 12 rows that hold the same 36 scores", () => {
    const source = section();
    const pivot = pivotCodexScores(source);
    expect(source.rows).toHaveLength(36);
    expect(pivot.rows).toHaveLength(12);
    const back = pivot.rows.flatMap((row) =>
      (["stars1", "stars2", "stars3"] as const).map((key, at) => ({
        category: row.category,
        rarity: row.rarity,
        stars: at + 1,
        score: row[key],
      })),
    );
    const key = (row: Record<string, unknown>) =>
      JSON.stringify([row.category, row.rarity, row.stars, row.score]);
    expect(back.map(key).sort()).toEqual(source.rows.map(key).sort());
  });

  it("keeps the first-seen order of category and rarity", () => {
    const pivot = pivotCodexScores(section());
    expect(pivot.rows.slice(0, 5).map((row) => [(row.category as { eng: string }).eng, row.rarity])).toEqual([
      ["Fish", 0],
      ["Fish", 1],
      ["Fish", 2],
      ["Fish", 3],
      ["Insects", 0],
    ]);
  });

  it("returns the section as given when a star count is out of range", () => {
    const source = section();
    source.rows[0] = { ...source.rows[0], stars: 4 };
    expect(pivotCodexScores(source)).toBe(source);
  });
});
