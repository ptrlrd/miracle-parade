import { describe, expect, it } from "vitest";
import { carriedTags, tagFamily, tagHref, tagIsShared, tagName, tagSlug, tagTarget, typeLine } from "./tags";

const dictionary = new Map([
  ["clothing:top", { id: "clothing:top", family: "clothing", name: { eng: "Top", fra: "Haut" } }],
  ["clothing:outerwear", { id: "clothing:outerwear", family: "clothing", name: { eng: "Outerwear" } }],
]);

describe("tags", () => {
  it("splits an id into family and slug", () => {
    expect(tagFamily("color:white")).toBe("color");
    expect(tagSlug("material:natural-fiber")).toBe("natural-fiber");
  });

  it("points each tag at the list and filter that can show it", () => {
    expect(tagTarget("style:cool")).toEqual({ segment: "clothing", facet: "style", value: "cool" });
    expect(tagHref("clothing:outerwear")).toBe("/clothing?type=outerwear");
    expect(tagHref("furniture:water-feature")).toBe("/furniture?kind=water-feature");
    expect(tagHref("color:white")).toBe("/furniture?color=white");
    expect(tagHref("color:white", "clothing")).toBe("/clothing?color=white");
    expect(tagHref("material:wood", "furniture")).toBe("/furniture?material=wood");
    expect(tagHref("style:cool", "furniture")).toBe("/clothing?style=cool");
    expect(tagIsShared("color:white")).toBe(true);
    expect(tagIsShared("style:cool")).toBe(false);
    expect(tagHref("dish:dessert")).toBeNull();
    expect(tagHref("ingredient:contains-fruit")).toBeNull();
  });

  it("names a tag in the reader's language and falls back to English or the slug", () => {
    expect(tagName(dictionary, "clothing:top", "fra")).toBe("Haut");
    expect(tagName(dictionary, "clothing:outerwear", "fra")).toBe("Outerwear");
    expect(tagName(dictionary, "material:natural-fiber", "eng")).toBe("natural fiber");
  });

  it("builds the type line without repeats and collects every carried tag", () => {
    const piece = {
      slot: { value: "clothing:top" },
      subType: { value: "clothing:outerwear" },
      colors: { value: ["color:gray"] },
      materials: { value: ["material:fabric"] },
      styles: { value: ["style:cool"] },
    };
    expect(typeLine(piece, dictionary, "eng")).toBe("Top · Outerwear");
    expect(carriedTags(piece)).toEqual([
      "clothing:top",
      "clothing:outerwear",
      "color:gray",
      "material:fabric",
      "style:cool",
    ]);
    expect(carriedTags({})).toEqual([]);
  });
});
