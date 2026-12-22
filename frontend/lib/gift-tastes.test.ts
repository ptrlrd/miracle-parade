import { describe, expect, it } from "vitest";
import {
  ALSO_DISLIKES,
  ALSO_LIKES,
  giftIndex,
  carrierEntries,
  hasGiftData,
  isTasteKey,
  lacksGiftData,
  whoWants,
  matchGifts,
  splitTastes,
  fitsTwoLines,
  lovesAcross,
  tasteItem,
  tasteTag,
  tasteThings,
  type GiftNeighbor,
} from "./gift-tastes";

const neighbor = (id: string, tastes: Partial<GiftNeighbor>): GiftNeighbor => ({
  id,
  name: id,
  href: `/neighbors/${id}`,
  art: { id, kind: "neighbor" },
  loved: [],
  liked: [],
  alsoLikes: [],
  disliked: [],
  alsoDislikes: [],
  ...tastes,
});

const LAMP = { key: "furniture.1", name: "Moon Lamp", href: "/furniture/moon-lamp" };
const BLACK = { key: "taste:black", name: "Black" };

describe("gift tastes", () => {
  it("splits a comma-separated row and drops repeats and blanks", () => {
    expect(splitTastes("Black, White,  Fruit dishes, black,")).toEqual([
      "Black",
      "White",
      "Fruit dishes",
    ]);
    expect(splitTastes("赤、 オレンジ")).toEqual(["赤", "オレンジ"]);
    expect(splitTastes("")).toEqual([]);
  });

  it("reads the community rows by their English label", () => {
    const extra = [
      { label: { eng: "Role" }, value: { eng: "Actor" } },
      { label: { eng: "Also likes", jpn: "好きなもの" }, value: { eng: "Black, Slippers" } },
      { label: { eng: "Also dislikes" }, value: { eng: "Peppers" } },
    ];
    const read = (text: { eng?: string }) => text.eng ?? "";
    expect(tasteThings(extra, ALSO_LIKES, read)).toEqual([
      { key: "taste:black", name: "Black" },
      { key: "taste:slippers", name: "Slippers" },
    ]);
    expect(tasteThings(extra, ALSO_DISLIKES, read).map((thing) => thing.name)).toEqual(["Peppers"]);
    expect(tasteThings(undefined, ALSO_LIKES, read)).toEqual([]);
  });

  it("indexes every gift and taste by who loves, likes or dislikes it", () => {
    const manna = neighbor("manna", { loved: [LAMP], alsoLikes: [BLACK] });
    const yunguo = neighbor("yunguo", { liked: [LAMP], alsoDislikes: [BLACK] });
    const quiet = neighbor("quiet", {});
    const index = giftIndex([manna, yunguo, quiet]);
    expect(index.map((entry) => entry.thing.name)).toEqual(["Moon Lamp", "Black"]);
    expect(index[0].loves).toEqual([manna]);
    expect(index[0].likes).toEqual([yunguo]);
    expect(index[1].likes).toEqual([manna]);
    expect(index[1].dislikes).toEqual([yunguo]);
    expect(hasGiftData(manna)).toBe(true);
    expect(hasGiftData(quiet)).toBe(false);
    expect(giftIndex([])).toEqual([]);
  });

  it("filters by a typed name", () => {
    const index = giftIndex([neighbor("manna", { loved: [LAMP], alsoLikes: [BLACK] })]);
    expect(matchGifts(index, " lamp ").map((entry) => entry.thing.name)).toEqual(["Moon Lamp"]);
    expect(matchGifts(index, "")).toHaveLength(2);
    expect(matchGifts(index, "zzz")).toEqual([]);
  });
});

describe("gift tastes by tag", () => {
  const WHITE = { key: "tag:color:white", name: "White" };
  const heyu = neighbor("heyu", {
    loved: [{ key: "clothing.1", name: "Unfallen Rain Top" }],
    likedTags: [WHITE],
    likedTagIds: ["color:white"],
    dislikedTags: [{ key: "tag:material:metal", name: "Metal" }],
    dislikedTagIds: ["material:metal"],
    giftable: true,
  });
  const tika = neighbor("tika", { likedTagIds: ["material:wood"], likedTags: [{ key: "tag:material:wood", name: "Wood" }] });
  const stool = {
    key: "furniture.2",
    name: "Fabricart Stool",
    tags: ["color:white", "material:wood", "material:metal"],
  };
  const shirt = { key: "clothing.1", name: "Unfallen Rain Top", tags: ["color:gray"] };

  it("matches an item to the Neighbors whose liked or disliked tag it carries", () => {
    const wants = whoWants(stool, [heyu, tika]);
    expect(wants.likes).toEqual([heyu, tika]);
    expect(wants.dislikes).toEqual([heyu]);
    expect(wants.loves).toEqual([]);
  });

  it("still reports a loved item that carries none of the tags", () => {
    expect(whoWants(shirt, [heyu, tika]).loves).toEqual([heyu]);
  });

  it("answers a typed name and stays empty for no query or no fans", () => {
    expect(carrierEntries([stool, shirt], [heyu, tika], " stool ").map((entry) => entry.thing.name)).toEqual([
      "Fabricart Stool",
    ]);
    expect(carrierEntries([stool], [heyu], "")).toEqual([]);
    expect(carrierEntries([{ key: "x", name: "Rock", tags: [] }], [heyu], "rock")).toEqual([]);
  });

  it("indexes tags next to items and counts them as data", () => {
    const index = giftIndex([heyu]);
    expect(index.map((entry) => entry.thing.key)).toContain("tag:color:white");
    expect(hasGiftData(neighbor("tags-only", { likedTags: [WHITE] }))).toBe(true);
    expect(isTasteKey("tag:color:white")).toBe(true);
    expect(isTasteKey("clothing.1")).toBe(false);
  });

  it("lists only giftable Neighbors without a profile as missing data", () => {
    const quiet = neighbor("quiet", { giftable: true });
    const nerina = neighbor("nerina", { giftable: true, noProfile: true });
    const glenn = neighbor("glenn", { giftable: false });
    expect([quiet, nerina, glenn, heyu].filter(lacksGiftData)).toEqual([quiet]);
  });
});

describe("lovesAcross", () => {
  it("keeps four across for short names", () => {
    expect(lovesAcross(["Apple", "Bamboo Log", "Peach Jam"])).toBe(4);
  });

  it("drops to three when a name needs a third line", () => {
    expect(lovesAcross(["Apple", "Granny's Veggie Fried Rice"])).toBe(3);
    expect(lovesAcross(["Bamboo Apple Slushie"])).toBe(3);
  });

  it("drops to three when one word is wider than the cell", () => {
    expect(lovesAcross(["Professional Projector"])).toBe(3);
  });

  it("lets wide scripts break anywhere", () => {
    expect(fitsTwoLines("竹林の木製人形", 10)).toBe(true);
    expect(fitsTwoLines("竹林の木製人形竹林の木製人形竹林", 10)).toBe(false);
  });
});

describe("tasteTag", () => {
  const lists = [
    { segment: "furniture" as const, href: "/furniture?color=white", count: 4 },
    { segment: "clothing" as const, href: "/clothing?color=white", count: 0 },
  ];

  it("keeps only the lists with matches", () => {
    expect(tasteTag({ key: "tag:color:white", name: "White", lists }).segments).toEqual(["furniture"]);
  });

  it("has no category without lists", () => {
    expect(tasteTag({ key: "tag:dish:fruit", name: "Contains Fruit" }).segments).toEqual([]);
  });
});

describe("tasteItem", () => {
  it("makes a tile from an item with a page and art", () => {
    const art = { id: "x", kind: "furniture" as const };
    expect(tasteItem({ key: "x", name: "Lamp", href: "/furniture/lamp", art })).toEqual([
      { key: "x", name: "Lamp", href: "/furniture/lamp", art },
    ]);
  });

  it("skips a taste with no page", () => {
    expect(tasteItem({ key: "taste:fertilizer", name: "Fertilizer" })).toEqual([]);
  });
});
