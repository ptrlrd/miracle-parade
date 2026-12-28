import { describe, expect, it, vi } from "vitest";
import { familyOf, furnitureFamilies, groupFurniture, pairOf, surfacePairs } from "@/lib/furniture-families";
import type { Furniture } from "@/types/game-data";

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));

interface Options {
  sub?: string;
  source?: string;
  set?: string;
  text?: string;
}

let next = 0;
function piece(name: string, { sub = "Decor", source = "Glenn's Goods", set, text }: Options = {}): Furniture {
  next += 1;
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/, "");
  return {
    id: `furniture.${slug}`,
    slug,
    kind: "furniture",
    catalogNo: next,
    name: { eng: name },
    description: text ? { eng: text } : {},
    subCategory: sub,
    setTheme: { value: set ?? null },
    sources: { value: source ? [{ type: "shop", label: { eng: source } }] : [] },
  } as unknown as Furniture;
}
const named = (list: readonly Furniture[]) => furnitureFamilies(list).map(({ stem, differs, members }) => [stem, differs, members.length]);

describe("furniture families", () => {
  it("groups pieces that differ by a number, a note, a size or a color", () => {
    expect(
      named([
        ...[1, 2, 3].map((n) => piece(`Jolly Game Piece No. ${n}`)),
        ...["Do", "Re", "Do (High)"].map((note) => piece(`Music Tile: ${note}`)),
        ...["Large", "Small"].map((size) => piece(`${size} Trading Rack`)),
        ...["Wooden", "Darkwood"].map((wood) => piece(`Rustic ${wood} Divider`)),
      ]),
    ).toEqual([
      ["Jolly Game Piece", "number", 3],
      ["Music Tile", "note", 3],
      ["Trading Rack", "size", 2],
      ["Rustic Divider", "color", 2],
    ]);
  });

  it("takes the patterned pieces along when most of the family is a color", () => {
    expect(named(["Mint", "Orange", "Floral"].map((word) => piece(`Fresh Start ${word} Bed`)))).toEqual([["Fresh Start Bed", "color", 3]]);
  });

  const first = (names: readonly string[]) => furnitureFamilies(names.map((name) => piece(name)))[0];

  it("takes variants named with two words and splits off a family of their own", () => {
    const beds = first(["Mint", "Sky Blue", "Orange", "Green Diamond"].map((word) => `Fresh Start ${word} Bed`));
    expect(beds).toMatchObject({ stem: "Fresh Start Bed", differs: "color", complete: true });
    expect(beds.members).toHaveLength(4);
    const gems = ["Pink", "Green", "Rough Pink", "Rough Green", "Rough Blue"].map((word) => piece(`Amberfall ${word} Gems`));
    expect(named(gems)).toEqual([
      ["Amberfall Rough Gems", "color", 3],
      ["Amberfall Gems", "color", 2],
    ]);
    expect(furnitureFamilies(gems).every(({ complete }) => complete)).toBe(true);
    const plushies = ["Black Cat", "Gray Cat", "Pink Capybara", "Blue Capybara"].map((word) => piece(`Handmade ${word} Plushie`));
    expect(named(plushies)).toEqual([
      ["Handmade Cat Plushie", "color", 2],
      ["Handmade Capybara Plushie", "color", 2],
    ]);
  });

  it("is complete only when no other piece fits and no number or note is missing", () => {
    expect(first(["Fresh Start Mint Bed", "Fresh Start Orange Bed", "Fresh Start Bunk Canopy Bed"])).toMatchObject({ complete: false });
    expect(first(["Fresh Start Mint Bed", "Fresh Start Orange Bed", "Fresh Start Very Pale Pink Bed"])).toMatchObject({ complete: false });
    expect(first(["Gift Box #1", "Gift Box #2"]).complete).toBe(true);
    expect(first(["Gift Box #1", "Gift Box #3"]).complete).toBe(false);
    expect(first(["Music Tile: Do", "Music Tile: Re"]).complete).toBe(false);
  });

  it("leaves pieces alone when the words, the type or the source do not match", () => {
    expect(named([piece("Red Vending Machine"), piece("Street Vending Machine")])).toEqual([]);
    expect(named([piece("Red Chair"), piece("Blue Chair")])).toEqual([]);
    expect(named([piece("Red Garden Chair", { sub: "Seating" }), piece("Blue Garden Chair", { sub: "Beds" })])).toEqual([]);
    expect(named([piece("Flower Box #1", { source: "Loomix Mart" }), piece("Flower Box #2", { source: "" })])).toEqual([]);
  });

  it("accepts a shared set in place of a shared source", () => {
    const podiums = [1, 2].map((n) => piece(`Green Pitch Podium No. ${n}`, { source: "", set: "Green Pitch" }));
    expect(named(podiums)).toEqual([["Green Pitch Podium", "number", 2]]);
  });

  it("orders members by number, note or size and leads with a page that search already shows", () => {
    const racks = furnitureFamilies(["Large", "Medium", "Small"].map((size) => piece(`${size} Trading Rack`)))[0];
    expect(racks.members).toEqual(["furniture.small-trading-rack", "furniture.medium-trading-rack", "furniture.large-trading-rack"]);
    const gems = furnitureFamilies([piece("Amberfall Pink Gems"), piece("Amberfall Unlisted Gems"), piece("Amberfall White Gems")])[0];
    expect(gems.lead).toBe("furniture.amberfall-unlisted-gems");
    const tiles = furnitureFamilies(["Do", "Re"].map((note) => piece(`Music Tile: ${note}`)))[0];
    expect(tiles.lead).toBe("furniture.music-tile-re");
  });

  it("finds the family of a piece and nothing for a piece without one", () => {
    const groups = groupFurniture([piece("Odd Lamp"), ...[1, 2].map((n) => piece(`Gift Box #${n}`))], null);
    expect(familyOf(groups, "furniture.gift-box-2")?.stem).toBe("Gift Box");
    expect(familyOf(groups, "furniture.odd-lamp")).toBeNull();
  });
});

describe("wall and floor pairs", () => {
  const wall = (name: string, more: Options = {}) => piece(name, { sub: "Wall", ...more });
  const floor = (name: string, more: Options = {}) => piece(name, { sub: "Flooring", ...more });

  it("pairs by set, then by name, then by the shared description", () => {
    const pairs = surfacePairs([
      wall("Baridi Woven Wall Panel", { set: "Baridi" }),
      floor("Baridi Mat Flooring", { set: "Baridi" }),
      wall("Toasty Wallpaper"),
      floor("Toasty Flooring"),
      wall("Dusklight Wall", { text: "From the Dusklight collection." }),
      floor("Dusklight Checkered Flooring", { text: "From the Dusklight collection." }),
    ]);
    expect(pairs).toEqual([
      ["furniture.baridi-woven-wall-panel", "furniture.baridi-mat-flooring"],
      ["furniture.toasty-wallpaper", "furniture.toasty-flooring"],
      ["furniture.dusklight-wall", "furniture.dusklight-checkered-flooring"],
    ]);
    const groups = { families: [], pairs };
    expect(pairOf(groups, "furniture.toasty-flooring")).toBe("furniture.toasty-wallpaper");
    expect(pairOf(groups, "furniture.toasty-wallpaper")).toBe("furniture.toasty-flooring");
    expect(pairOf(groups, "furniture.other")).toBeNull();
  });

  it("does not guess when a match is missing or not the only one", () => {
    expect(surfacePairs([wall("Simple Wallpaper"), floor("Teak Flooring")])).toEqual([]);
    expect(surfacePairs([wall("Daisy Wallpaper", { set: "Daisy" }), wall("Rose Wallpaper", { set: "Daisy" }), floor("Daisy Mat", { set: "Daisy" })])).toEqual([]);
  });
});
