import { describe, expect, it } from "vitest";
import { shownItems } from "./name-index";

const item = (href: string) => ({ href });

describe("shownItems", () => {
  it("is the first cards when the list is longer than a screenful", () => {
    const cards = [item("/a"), item("/b")];
    expect(shownItems({ cards, everything: null })).toEqual(cards);
  });

  it("is the whole list when it all fits", () => {
    const everything = [item("/a"), item("/b")];
    expect(shownItems({ cards: [], everything })).toEqual(everything);
  });
});
