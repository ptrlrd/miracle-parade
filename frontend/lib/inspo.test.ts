import { describe, expect, it } from "vitest";
import { entityHref, entityPath } from "@/lib/entity-links";
import { inspoCardItemSlug, inspoCardPath, isInspoCard } from "@/lib/inspo";
import { prepareIndex, searchIndex } from "@/lib/search-index";
import { detailPaths } from "@/lib/sitemap";

describe("folding Inspo Card recipes into the item page", () => {
  it("recognizes only Inspo Card recipes", () => {
    expect(isInspoCard({ kind: "recipe", slug: "inspo-card-nelumbra-wallpaper" })).toBe(true);
    expect(isInspoCard({ kind: "recipe", slug: "fruity-popcorn" })).toBe(false);
    expect(isInspoCard({ kind: "recipe", slug: "inspo-card-" })).toBe(false);
    expect(isInspoCard({ kind: "furniture", slug: "inspo-card-nelumbra-wallpaper" })).toBe(false);
  });

  it("maps the card to the crafted item section", () => {
    expect(inspoCardItemSlug("inspo-card-nelumbra-wallpaper")).toBe("nelumbra-wallpaper");
    expect(inspoCardPath("inspo-card-nelumbra-wallpaper")).toBe("/furniture/nelumbra-wallpaper#craft");
    expect(inspoCardPath("fruity-popcorn")).toBeNull();
  });

  it("points every internal link at the item section but keeps the page's own path", () => {
    const card = { kind: "recipe" as const, slug: "inspo-card-diy-bench" };
    expect(entityHref(card)).toBe("/furniture/diy-bench#craft");
    expect(entityPath(card)).toBe("/recipes/inspo-card-diy-bench");
    expect(entityHref({ kind: "recipe", slug: "fruity-popcorn" })).toBe("/recipes/fruity-popcorn");
  });

  it("keeps a card on its own page while the furniture has none", () => {
    const card = { kind: "recipe" as const, slug: "inspo-card-diy-bench" };
    expect(entityHref(card, () => false)).toBe("/recipes/inspo-card-diy-bench");
    expect(entityHref(card, (slug) => slug === "diy-bench")).toBe("/furniture/diy-bench#craft");
    const alone = prepareIndex([
      { id: "recipe.1", kind: "recipe", slug: card.slug, name: "Inspo Card: DIY Bench", catalogNo: 1 },
      { id: "clothing.1", kind: "clothing", slug: "diy-bench", name: "Bench Hat", catalogNo: 1 },
    ]);
    expect(searchIndex(alone, "inspo", 5)[0].results[0].href).toBe("/recipes/inspo-card-diy-bench");
  });

  it("links search results for a card to the item section", () => {
    const index = prepareIndex([
      { id: "furniture.1", kind: "furniture", slug: "diy-bench", name: "Workbench", catalogNo: 1 },
      { id: "recipe.1", kind: "recipe", slug: "inspo-card-diy-bench", name: "Inspo Card: DIY Bench", catalogNo: 1 },
    ]);
    const [group] = searchIndex(index, "diy bench", 5);
    expect(group.results[0].href).toBe("/furniture/diy-bench#craft");
  });

  it("leaves cards out of the sitemap and keeps other recipes", () => {
    const paths = detailPaths({ recipes: ["inspo-card-diy-bench", "fruity-popcorn"], furniture: ["diy-bench"] });
    expect(paths).toEqual(["/recipes/fruity-popcorn", "/furniture/diy-bench"]);
  });
});
