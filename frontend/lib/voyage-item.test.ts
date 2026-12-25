import { describe, expect, it } from "vitest";
import type { VoyageIslet, VoyageZone } from "@/app/components/tools/VoyageGuide";
import type { DataTable } from "./data-tables";
import { findItem, growsItem, otherZonesWith, voyageItems } from "./voyage-item";

const islet = (name: string, ...specialties: [string, string][]): VoyageIslet => ({
  name,
  kind: "",
  kindKey: "",
  id: null,
  icon: "",
  spot: null,
  unlock: "",
  tiers: [],
  creatures: [],
  specialties: specialties.map(([label, slug]) => ({ name: label, href: `/gallery/${slug}` })),
  skill: "",
  companions: [],
});

const zone = (id: string, ...islets: VoyageIslet[]): VoyageZone => ({ id, title: `Zone ${id}`, map: null, islets });

const ZONES = [
  zone("h83", islet("Ashen Ore Islet", ["Iron Ore", "iron-ore"]), islet("Night Bamboo Islet", ["Bamboo", "bamboo"])),
  zone("h84", islet("Snowspring Islet", ["Pine", "welcoming-pine"]), islet("Pinespring Islet", ["Pine", "welcoming-pine"])),
  zone("t31", islet("Orevale Islet", ["Iron Ore", "iron-ore"], ["Violet", "violet"])),
];

const cell = (...refs: string[]) => refs.map((ref) => ({ ref, name: { eng: ref } }));
const section = (id: string, rows: DataTable["sections"][number]["rows"]) => ({ id, title: {}, columns: [], rows });
const GROWTH: DataTable = {
  title: {},
  sections: [
    section("trees", [{ plant: cell("pine"), wood: cell("frostpine") }]),
    section("chopping", [
      { plant: cell("fir"), drop: cell("fir-wood"), chance: 27 },
      { plant: cell("fir"), drop: cell("broken") },
      { plant: cell("pine"), drop: cell("broken") },
      { plant: cell("fir"), drop: cell("recipe.1") },
    ]),
  ],
};
const DROPS: DataTable = { title: {}, sections: [section("stone-deposits", [{ item: cell("iron") }, { item: cell("iron") }])] };
const PAGES = new Map(
  (
    [
      ["pine", "welcoming-pine", "Welcoming Pine"],
      ["frostpine", "frostpine-wood", "Frostpine Wood"],
      ["fir", "fir", "Fir"],
      ["fir-wood", "fir-wood", "Fir Wood"],
      ["broken", "broken-wood", "Broken Wood"],
      ["iron", "iron-ore", "Iron Ore"],
    ] as const
  ).map(([id, slug, name]) => [id, { slug, name }]),
);
const ITEMS = voyageItems(GROWTH, DROPS, PAGES);
const where = (slug: string | null) => findItem(ZONES, ITEMS, slug);
const islets = (slug: string) => where(slug)?.islets.map((entry) => `${entry.zone}:${entry.islet.name}`);

describe("the things the map knows by name", () => {
  it("joins trees to their woods and leaves out what has no page", () => {
    expect(ITEMS.map(({ slug, tree, trees }) => [slug, tree, trees])).toEqual([
      ["fir", true, []],
      ["welcoming-pine", true, []],
      ["fir-wood", false, ["fir"]],
      ["broken-wood", false, ["fir", "welcoming-pine"]],
      ["frostpine-wood", false, ["welcoming-pine"]],
      ["iron-ore", false, []],
    ]);
  });

  it("is empty when the tables cannot be read", () => {
    expect(voyageItems(null, null, PAGES)).toEqual([]);
  });
});

describe("finding an item on the map", () => {
  it("names every islet in zone order, by the link and not the shown name", () => {
    expect(islets("iron-ore")).toEqual(["h83:Ashen Ore Islet", "t31:Orevale Islet"]);
    expect(islets("welcoming-pine")).toEqual(["h84:Snowspring Islet", "h84:Pinespring Islet"]);
    expect(where("welcoming-pine")).toMatchObject({ name: "Welcoming Pine", tree: true });
    expect(where("Pine")).toBeNull();
  });

  it("shows a wood on the islets of its trees", () => {
    expect(islets("frostpine-wood")).toEqual(islets("welcoming-pine"));
    expect(where("frostpine-wood")?.tree).toBe(false);
  });

  it("marks only the islets that have it", () => {
    const slugs = where("bamboo")!.slugs;
    expect(ZONES.flatMap((each) => each.islets).filter((each) => growsItem(each, slugs)).map((each) => each.name)).toEqual([
      "Night Bamboo Islet",
    ]);
  });

  it("takes the name of any other specialty from the islet", () => {
    expect(where("violet")).toMatchObject({ name: "Violet", tree: false });
  });

  it("keeps a real thing without an islet and ignores an unknown one", () => {
    expect(where("fir")).toMatchObject({ name: "Fir", islets: [] });
    expect(where("fir-wood")).toMatchObject({ name: "Fir Wood", islets: [] });
    expect(where("no-such-thing")).toBeNull();
    expect(where(null)).toBeNull();
  });
});

describe("searching every zone", () => {
  it("lists the other zones that match", () => {
    expect(otherZonesWith(ZONES, "h83", "iron").map((each) => each.id)).toEqual(["t31"]);
    expect(otherZonesWith(ZONES, "h83", "snowspring").map((each) => each.id)).toEqual(["h84"]);
    expect(otherZonesWith(ZONES, "h83", "")).toEqual([]);
  });
});
