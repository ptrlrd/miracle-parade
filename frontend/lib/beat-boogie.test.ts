import { describe, expect, it } from "vitest";
import type { DataTable } from "@/lib/data-tables";
import { groupSongs, pickerSongs } from "./beat-boogie";

const text = (eng: string, jpn?: string) => ({ eng, ...(jpn ? { jpn } : {}) });

const table: DataTable = {
  title: text("Beat Boogie"),
  sections: [
    {
      id: "songs",
      title: text("Songs"),
      columns: [],
      rows: [
        { song: text("First", "ひとつめ"), difficulty: text("Easy"), tempo: 110, notes: 26 },
        { song: text("First", "ひとつめ"), difficulty: text("Hard"), tempo: 110, notes: 47 },
        { song: text("Second"), difficulty: text("Easy"), tempo: 150, notes: 32 },
      ],
    },
    {
      id: "ranks",
      title: text("Ranks"),
      columns: [],
      rows: [
        { song: text("First"), difficulty: text("Easy"), c: 78, b: 390, a: 507, s: 741 },
        { song: text("First"), difficulty: text("Hard"), c: 141, b: 705, a: 917, s: 1340 },
        { song: text("Second"), difficulty: text("Easy"), c: 96, b: 480, a: 624, s: 912 },
      ],
    },
  ],
};

describe("groupSongs", () => {
  it("gathers one row per song with the notes of each difficulty", () => {
    const { songs, difficulties } = groupSongs(table, "eng");
    expect(difficulties.map((each) => each.key)).toEqual(["Easy", "Hard"]);
    expect(songs).toEqual([
      { name: "First", tempo: 110, notes: { Easy: 26, Hard: 47 } },
      { name: "Second", tempo: 150, notes: { Easy: 32 } },
    ]);
  });

  it("groups the rank scores by difficulty in song order", () => {
    const { ranksByDifficulty } = groupSongs(table, "eng");
    expect(ranksByDifficulty.map((each) => each.key)).toEqual(["Easy", "Hard"]);
    expect(ranksByDifficulty[0].ranks).toEqual([
      { song: "First", c: 78, b: 390, a: 507, s: 741 },
      { song: "Second", c: 96, b: 480, a: 624, s: 912 },
    ]);
    expect(ranksByDifficulty[1].ranks).toHaveLength(1);
  });

  it("writes names in the page language when the table has them", () => {
    expect(groupSongs(table, "jpn").songs[0].name).toBe("ひとつめ");
  });

  it("reads an empty table as no songs", () => {
    expect(groupSongs({ title: text("x"), sections: [] }, "eng")).toEqual({
      difficulties: [],
      songs: [],
      ranksByDifficulty: [],
    });
  });
});

describe("pickerSongs", () => {
  it("joins notes, rank scores and jelly steps per song", () => {
    const withJelly: DataTable = {
      ...table,
      sections: [
        ...table.sections,
        { id: "jelly-rewards", title: text("Jelly"), columns: [], rows: [{ song: text("First"), j3: 78, j10: 390 }] },
      ],
    };
    const [first, second] = pickerSongs(withJelly, "eng", ["j3", "j10"]);
    expect(first.ranks.Hard).toEqual({ c: 141, b: 705, a: 917, s: 1340 });
    expect(first.jelly).toEqual({ j3: 78, j10: 390 });
    expect(second.jelly).toEqual({});
    expect(second.notes).toEqual({ Easy: 32 });
  });
});
