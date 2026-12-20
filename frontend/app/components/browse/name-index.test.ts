import { describe, expect, it } from "vitest";
import { escapeHtml, nameIndexHtml, shownItems, unlistedItems } from "./name-index";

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

describe("nameIndexHtml", () => {
  it("escapes names and addresses", () => {
    expect(escapeHtml(`<a href="x">Tom & 'Jerry'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jerry&#39;&lt;/a&gt;",
    );
  });

  it("writes one link per item with the locale prefix", () => {
    expect(nameIndexHtml([{ href: "/recipes/a-b", name: "A & B" }], "/fra")).toBe(
      '<a href="/fra/recipes/a-b">A &amp; B</a>',
    );
  });
});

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
