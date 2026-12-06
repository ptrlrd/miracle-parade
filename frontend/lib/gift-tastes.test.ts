import { describe, expect, it } from "vitest";
import {
  ALSO_DISLIKES,
  ALSO_LIKES,
  giftIndex,
  hasGiftData,
  matchGifts,
  splitTastes,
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
    expect(index.map((entry) => entry.thing.name)).toEqual(["Black", "Moon Lamp"]);
    expect(index[1].loves).toEqual([manna]);
    expect(index[1].likes).toEqual([yunguo]);
    expect(index[0].likes).toEqual([manna]);
    expect(index[0].dislikes).toEqual([yunguo]);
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
