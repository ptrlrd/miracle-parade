import { describe, expect, it } from "vitest";
import { giftGroups, giftOrder, giftPlanHref, giftProgress, giftTickId, type PlanNeighbor } from "./gift-plan";

const LAMP = { key: "furniture.1", name: "Moon Lamp" };

const neighbor = (id: string, loved = [LAMP]): PlanNeighbor => ({
  id: `neighbor.${id}`,
  slug: id,
  name: id,
  href: `/neighbors/${id}`,
  art: { id, kind: "neighbor" },
  loved,
  liked: [],
  alsoLikes: [],
  disliked: [],
  alsoDislikes: [],
});

const nerina = neighbor("nerina", []);
const page = [neighbor("a"), nerina, neighbor("b"), neighbor("c")];
const slugs = (list: readonly PlanNeighbor[]) => list.map(({ slug }) => slug);
const foundOnly = (...ids: string[]) => (id: string) => ids.includes(id);

describe("the gift plan", () => {
  it("puts who was gifted before opening after the rest, and a Neighbor with no gift data last", () => {
    expect(slugs(giftOrder(page, []))).toEqual(["a", "b", "c", "nerina"]);
    expect(slugs(giftOrder(page, ["gift:neighbor.a", "water"]))).toEqual(["b", "c", "a", "nerina"]);
  });

  it("splits found from not found, and drops the second group when only found ones are asked for", () => {
    const isFound = foundOnly("neighbor.b", "neighbor.nerina");
    const read = (options: { split: boolean; onlyFound: boolean }) =>
      giftGroups(giftOrder(page, []), isFound, options).map(({ key, neighbors }) => [key, slugs(neighbors)]);
    expect(read({ split: true, onlyFound: false })).toEqual([
      ["yours", ["b", "nerina"]],
      ["notFound", ["a", "c"]],
    ]);
    expect(read({ split: true, onlyFound: true })).toEqual([["yours", ["b", "nerina"]]]);
    expect(read({ split: false, onlyFound: false })).toEqual([["everyone", ["a", "b", "c", "nerina"]]]);
  });

  it("counts only found Neighbors that take gifts, and gives no total without found marks", () => {
    const done = ["gift:neighbor.a", "gift:neighbor.b", "market"];
    const isFound = foundOnly("neighbor.b", "neighbor.c", "neighbor.nerina");
    expect(giftProgress(page, done, isFound)).toEqual({ done: 1, total: 2, all: false });
    expect(giftProgress(page, [...done, "gift:neighbor.c"], isFound)).toEqual({ done: 2, total: 2, all: true });
    expect(giftProgress(page, done, null)).toEqual({ done: 2, total: null, all: false });
    expect(giftProgress(page, [], foundOnly("neighbor.nerina"))).toEqual({ done: 0, total: 0, all: false });
  });

  it("builds the tick id and the address other pages use", () => {
    expect(giftTickId("neighbor.11")).toBe("gift:neighbor.11");
    expect(giftPlanHref("glenn")).toBe("/neighbors?doing=gifting#gift-glenn");
  });
});
