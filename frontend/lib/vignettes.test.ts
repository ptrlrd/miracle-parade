import { describe, expect, it } from "vitest";
import type { DataTable } from "@/lib/data-tables";
import {
  fieldLabels,
  filterTiles,
  openTileId,
  shapeVignettes,
  skillLevels,
  slugify,
  splitLines,
  tileIds,
  wantedKinds,
} from "@/lib/vignettes";
import type { Entity } from "@/types/game-data";

const text = (eng: string) => ({ eng });

const table: DataTable = {
  title: text("Vignettes"),
  sections: [
    {
      id: "story",
      title: text("Story Vignettes"),
      columns: [
        { key: "name", type: "text", label: text("Vignette") },
        { key: "stars", type: "number", label: text("Stars") },
        { key: "size", type: "text", label: text("Setup area") },
        { key: "items", type: "items", label: text("Required items") },
        { key: "other", type: "text", label: text("Also needs") },
        { key: "rules", type: "text", label: text("Placement rule") },
      ],
      rows: [
        {
          name: text("Seating Nook"),
          stars: 1,
          size: text("6 x 6"),
          items: [
            { qty: 1, ref: "furniture.1", name: text("Ginkgo Bench") },
            { qty: 2, ref: "furniture.404", name: text("Lost Lamp") },
          ],
          rules: text("Bench next to lamp; Near water"),
        },
        { name: text("Breezy Flowerbed"), stars: 2, other: text("Any Flower x6; Seat x1") },
      ],
    },
    {
      id: "more",
      title: text("More"),
      columns: [{ key: "name", type: "text", label: text("Vignette") }],
      rows: [{ name: text("Seating Nook"), stars: 3 }, { name: text("") }],
    },
    {
      id: "decorating-skill",
      title: text("Decorating Skill levels"),
      columns: [
        { key: "level", type: "number", label: text("Level") },
        { key: "title", type: "text", label: text("Title") },
      ],
      rows: [
        { level: 2, title: text("Aspiring") },
        { level: 1, title: text("Apprentice"), unlocks: text("Unlock Vignette; Discover") },
      ],
    },
  ],
};

const bench = {
  id: "furniture.1",
  kind: "furniture",
  name: text("Ginkgo Leaf Bench"),
  icon: "https://cdn.example/bench.webp",
  slug: "ginkgo-leaf-bench",
} as unknown as Entity;

const lookup = (id: string) => (id === "furniture.1" ? bench : undefined);

describe("vignette tiles", () => {
  const groups = shapeVignettes(table, "eng", lookup);

  it("keeps the data order and leaves the skill levels out of the grid", () => {
    expect(groups.map((group) => group.id)).toEqual(["story", "more"]);
    expect(groups[0].tiles.map((tile) => tile.name)).toEqual(["Seating Nook", "Breezy Flowerbed"]);
  });

  it("drops rows with no name and keeps later groups after earlier ones", () => {
    expect(groups[1].tiles.map((tile) => tile.name)).toEqual(["Seating Nook"]);
  });

  it("gives every tile a unique readable id", () => {
    expect(groups.flatMap((group) => group.tiles.map((tile) => tile.id))).toEqual([
      "seating-nook",
      "breezy-flowerbed",
      "seating-nook-2",
    ]);
  });

  it("links resolved items with their icon and shows unresolved ones as plain text", () => {
    const [resolved, lost] = groups[0].tiles[0].items;
    expect(resolved).toMatchObject({ name: "Ginkgo Leaf Bench", icon: "https://cdn.example/bench.webp" });
    expect(resolved.href).toContain("ginkgo-leaf-bench");
    expect(resolved.qty).toBeUndefined();
    expect(lost).toEqual({ name: "Lost Lamp", qty: 2 });
  });

  it("splits any-style requirements and placement rules into lines", () => {
    expect(groups[0].tiles[1].needs).toEqual(["Any Flower x6", "Seat x1"]);
    expect(groups[0].tiles[0].rules).toEqual(["Bench next to lamp", "Near water"]);
  });

  it("reads stars and size", () => {
    expect(groups[0].tiles[0]).toMatchObject({ stars: 1, size: "6 x 6" });
    expect(groups[0].tiles[1].size).toBe("");
  });
});

describe("skill levels and labels", () => {
  it("sorts levels and splits what they unlock", () => {
    const levels = skillLevels(table, "eng", lookup);
    expect(levels.map((level) => level.level)).toEqual([1, 2]);
    expect(levels[0].unlocks).toEqual(["Unlock Vignette", "Discover"]);
  });

  it("returns no levels without the section", () => {
    expect(skillLevels({ ...table, sections: [table.sections[0]] }, "eng", lookup)).toEqual([]);
  });

  it("takes field labels from the columns", () => {
    expect(fieldLabels(table, "eng")).toMatchObject({ size: "Setup area", rules: "Placement rule", items: "Required items" });
  });

  it("lists the kinds of the referenced entities", () => {
    expect(wantedKinds(table)).toEqual(["furniture"]);
  });
});

describe("open state from the address", () => {
  const tiles = [{ id: "seating-nook" }, { id: "breezy-flowerbed" }];

  it("opens the tile the hash names", () => {
    expect(openTileId("#seating-nook", tiles)).toBe("seating-nook");
    expect(openTileId("breezy-flowerbed", tiles)).toBe("breezy-flowerbed");
  });

  it("stays closed for an empty, unknown or broken hash", () => {
    expect(openTileId("", tiles)).toBeNull();
    expect(openTileId("#", tiles)).toBeNull();
    expect(openTileId("#nothing", tiles)).toBeNull();
    expect(openTileId("#%E0%A4%A", tiles)).toBeNull();
  });
});

describe("helpers", () => {
  it("filters by stars", () => {
    const rows = [{ stars: 1 }, { stars: 2 }, { stars: null }];
    expect(filterTiles(rows, null)).toHaveLength(3);
    expect(filterTiles(rows, 2)).toEqual([{ stars: 2 }]);
  });

  it("slugs names and numbers duplicates", () => {
    expect(slugify("Master's Rest!")).toBe("master-s-rest");
    expect(tileIds(["A", "A", "日本"])).toEqual(["a", "a-2", "vignette-3"]);
  });

  it("splits on both semicolon widths", () => {
    expect(splitLines("a; b；c ;")).toEqual(["a", "b", "c"]);
  });
});

describe("closing a tile", () => {
  it("goes back when this page pushed the entry and replaces when it was opened by a link", async () => {
    const { closeStep } = await import("./vignettes");
    expect(closeStep("pushed")).toBe("back");
    expect(closeStep("direct")).toBe("replace");
  });
});
