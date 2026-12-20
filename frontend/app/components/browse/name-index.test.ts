import { describe, expect, it } from "vitest";
import { unlistedItems } from "./name-index";

const item = (href: string) => ({ href });

describe("unlistedItems", () => {
  it("returns nothing when the whole list is already rendered", () => {
    const items = [item("/a"), item("/b")];
    expect(unlistedItems(items, { cards: [], everything: [] as never })).toEqual([]);
  });

  it("returns every item that is not in the first cards", () => {
    const items = [item("/a"), item("/b"), item("/c")];
    const cards = [{ href: "/b" }] as never;
    expect(unlistedItems(items, { cards, everything: null })).toEqual([item("/a"), item("/c")]);
  });
});
