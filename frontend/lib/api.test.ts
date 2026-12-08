import { describe, expect, it } from "vitest";
import { ALL_ENTITIES, FIXTURES } from "@/fixtures";
import {
  getBacklinks,
  getEntity,
  getGalleryEntity,
  hrefForRef,
  listEntities,
  listGallery,
  listUpdates,
  resolveRef,
  resolveRefs,
  search,
} from "@/lib/api";
import { catalogCode, entityHref, kindHref, SEGMENT_KINDS } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { artSource, GLYPHS, placeholderArt } from "@/lib/placeholder-art";
import { ENTITY_KINDS, GALLERY_KINDS, type EntityKind, type EntityRef } from "@/types/game-data";

const ref = (kind: EntityRef["kind"], slug: string): EntityRef => ({
  kind,
  id: `${kind}.${slug}`,
});

function refsOf(entity: (typeof ALL_ENTITIES)[number]): EntityRef[] {
  switch (entity.kind) {
    case "neighbor":
      return [...entity.lovedGifts, ...entity.likedGifts];
    case "critter":
      return entity.spawn.flatMap((rule) => rule.biomes);
    case "forage":
      return entity.locations;
    case "furniture":
      return entity.recipe ? [entity.recipe] : [];
    case "recipe":
      return [...(entity.output ? [entity.output] : []), ...entity.materials.map((m) => m.item)];
    default:
      return [];
  }
}

describe("fixtures", () => {
  it("has the expected number of public entities per kind", async () => {
    const counts = Object.fromEntries(
      await Promise.all(
        ENTITY_KINDS.map(async (kind) => [kind, (await listEntities(kind)).length] as const),
      ),
    );
    expect(counts).toEqual({
      neighbor: 12,
      critter: 18,
      crop: 8,
      forage: 8,
      furniture: 12,
      clothing: 2,
      recipe: 10,
      planetoid: 6,
      currency: 2,
      shop: 2,
      banner: 2,
      "furniture-set": 1,
      "outfit-set": 1,
      item: 3,
      islet: 2,
    });
  });

  it("has unique ids, and unique slugs within each route section", () => {
    const ids = ALL_ENTITIES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    const hrefs = ALL_ENTITIES.map((e) => entityHref(e));
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("derives Field.value as override ?? game ?? null", () => {
    const check = (value: unknown): void => {
      if (!value || typeof value !== "object") return;
      if (Array.isArray(value)) return value.forEach(check);
      const record = value as Record<string, unknown>;
      if ("value" in record && Object.keys(record).every((k) => /^(value|game|override)$/.test(k))) {
        expect(record.value).toEqual(record.override ?? record.game ?? null);
        return;
      }
      Object.values(record).forEach(check);
    };
    ALL_ENTITIES.forEach(check);
  });

  it("includes some unknown fields", async () => {
    const zuzu = await getEntity("neighbor", "zuzu");
    expect(zuzu?.birthday.value).toBeNull();
    const angler = await getEntity("critter", "lantern-angler");
    expect(angler?.sellPrice.value).toBeNull();
  });
});

describe("hidden entities (unnamed, held, dormant)", () => {
  const hidden = ALL_ENTITIES.filter((e) => e.visibility !== "public");

  it("exist in the raw fixtures", () => {
    expect(hidden.map((e) => e.slug).sort()).toEqual(["nebula-throne", "void-ray"]);
  });

  it("are never returned by the public data layer", async () => {
    for (const entity of hidden) {
      const listed = await listEntities(entity.kind);
      expect(listed.some((e) => e.id === entity.id)).toBe(false);
      expect(await getEntity(entity.kind, entity.slug)).toBeNull();
      expect(await resolveRef({ kind: entity.kind, id: entity.id })).toBeNull();
      expect(await hrefForRef({ kind: entity.kind, id: entity.id })).toBeNull();
      const hits = await search(localize(entity.name, "eng"), "eng");
      expect(hits.flatMap((g) => g.results).some((r) => r.id === entity.id)).toBe(false);
    }
    expect(await getGalleryEntity("void-ray")).toBeNull();
    expect((await listGallery()).some((e) => e.slug === "void-ray")).toBe(false);
  });
});

describe("references", () => {
  it("every ref on a public entity resolves to a public entity", async () => {
    for (const kind of ENTITY_KINDS) {
      for (const entity of await listEntities(kind)) {
        for (const r of refsOf(entity)) {
          expect(await resolveRef(r), `${entity.id} -> ${r.id}`).not.toBeNull();
        }
      }
    }
  });

  it("spawn biomes point at planetoids and furniture recipes point back", async () => {
    for (const critter of await listEntities("critter")) {
      const biomes = await resolveRefs(critter.spawn.flatMap((rule) => rule.biomes));
      expect(biomes.every((p) => p.kind === "planetoid")).toBe(true);
    }
    for (const item of await listEntities("furniture")) {
      if (!item.recipe) continue;
      const recipe = await resolveRef(item.recipe);
      expect(recipe?.output).toEqual({ kind: "furniture", id: item.id });
    }
  });

  it("resolveRefs keeps order and drops refs that do not resolve", async () => {
    const resolved = await resolveRefs([
      ref("crop", "moon-melon"),
      ref("critter", "void-ray"),
      ref("forage", "driftwood"),
      ref("crop", "does-not-exist"),
    ]);
    expect(resolved.map((e) => e.slug)).toEqual(["moon-melon", "driftwood"]);
  });

  it("builds hrefs per route section", async () => {
    expect(await hrefForRef(ref("critter", "starlit-koi"))).toBe("/gallery/starlit-koi");
    expect(await hrefForRef(ref("planetoid", "pearl-shoal"))).toBe("/starsea/pearl-shoal");
    expect(kindHref("neighbor")).toBe("/neighbors");
    expect(kindHref("forage")).toBe("/gallery");
  });
});

describe("listEntities", () => {
  it("filters by category and query, sorts and pages", async () => {
    const fish = await listEntities("critter", { category: "fish" });
    expect(fish).toHaveLength(6);
    expect(fish.every((c) => c.category === "fish")).toBe(true);

    const byQuery = await listEntities("furniture", { q: "stargazer" });
    expect(byQuery).toHaveLength(4);

    const sorted = await listEntities("neighbor", { sort: "name" });
    const names = sorted.map((n) => localize(n.name, "eng"));
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));

    const page = await listEntities("neighbor", { limit: 5, offset: 10 });
    expect(page).toHaveLength(2);
  });

  it("lists the gallery kinds together", async () => {
    const gallery = await listGallery();
    expect(gallery).toHaveLength(18 + 8 + 8);
    expect(new Set(gallery.map((e) => e.kind))).toEqual(new Set(GALLERY_KINDS));
    expect((await getGalleryEntity("sea-glass"))?.kind).toBe("forage");
  });
});

describe("getBacklinks", () => {
  const slugs = async (target: EntityRef) =>
    Object.fromEntries(
      (await getBacklinks(target)).map((g) => [g.relation, g.entities.map((e) => e.slug)]),
    );

  it("finds neighbors who love or like an item", async () => {
    expect(await slugs(ref("critter", "starlit-koi"))).toEqual({
      lovedBy: ["nilo"],
      likedBy: ["odette"],
    });
  });

  it("finds recipes using a material and neighbors who want it", async () => {
    const links = await slugs(ref("forage", "sea-glass"));
    expect(links.usedIn).toEqual([
      "stargazer-telescope-recipe",
      "seaside-lantern-recipe",
      "shell-chime-recipe",
    ]);
    expect(links.lovedBy).toEqual(["marlow"]);
    expect(links.likedBy).toEqual(["nilo"]);
  });

  it("finds the recipe that crafts a piece of furniture", async () => {
    const links = await slugs(ref("furniture", "cottage-stove"));
    expect(links.craftedFrom).toEqual(["cottage-stove-recipe"]);
    expect(links.likedBy).toEqual(["mochi", "zuzu"]);
  });

  it("finds critters and forage on a planetoid, without unverified ones", async () => {
    const links = await slugs(ref("planetoid", "pearl-shoal"));
    expect(links.spawnsHere).toEqual(["comet-carp", "glassy-eel", "ember-firefly"]);
    expect(links.foundHere).toEqual(["driftwood", "sea-glass"]);
  });

  it("finds the shops a neighbor runs", async () => {
    expect(await slugs(ref("neighbor", "mochi"))).toEqual({ runs: ["corner-store"] });
  });

  it("finds the shops that take a currency", async () => {
    expect((await slugs(ref("currency", "moon-coin"))).acceptedAt).toEqual([
      "corner-store",
      "fair-stall",
    ]);
    expect((await slugs(ref("currency", "tide-token"))).acceptedAt).toEqual(["fair-stall"]);
  });

  it("finds the Starsea Call pools a currency is spent on", async () => {
    expect((await slugs(ref("currency", "moon-coin"))).spentOn).toEqual(["quiet-harbor"]);
    expect((await slugs(ref("currency", "tide-token"))).spentOn).toEqual(["lantern-tide"]);
  });

  it("finds the Starsea Call pools that feature an item", async () => {
    expect((await slugs(ref("clothing", "moonbeam-cap"))).featuredIn).toEqual(["lantern-tide"]);
    expect((await slugs(ref("furniture", "stargazer-telescope"))).featuredIn).toEqual([
      "quiet-harbor",
    ]);
    expect((await slugs(ref("neighbor", "mochi"))).featuredIn).toBeUndefined();
  });

  it("finds the sets a piece is part of", async () => {
    expect((await slugs(ref("furniture", "stargazer-rug"))).partOf).toEqual(["stargazer"]);
    expect((await slugs(ref("clothing", "clover-tee"))).partOf).toEqual(["clover-stroll"]);
    expect((await slugs(ref("furniture", "cottage-stove"))).partOf).toBeUndefined();
    expect(await getBacklinks(ref("furniture-set", "stargazer"))).toEqual([]);
  });

  it("finds the items an entry comes in", async () => {
    expect((await slugs(ref("furniture", "cottage-chair"))).containedIn).toEqual([
      "housewarming-gift-box",
    ]);
    expect((await slugs(ref("furniture", "cottage-stove"))).containedIn).toBeUndefined();
    expect(await getBacklinks(ref("item", "housewarming-gift-box"))).toEqual([]);
  });

  it("finds the islets a creature or specialty is found on", async () => {
    expect((await slugs(ref("critter", "pebble-guppy"))).onIslets).toEqual(["minnow-shallows"]);
    expect((await slugs(ref("crop", "sugar-turnip"))).onIslets).toEqual(["minnow-shallows"]);
    expect((await slugs(ref("critter", "starlit-koi"))).onIslets).toBeUndefined();
    expect((await slugs(ref("neighbor", "pim"))).onIslets).toBeUndefined();
  });

  it("finds the islet a neighbor is met on", async () => {
    expect((await slugs(ref("neighbor", "pim"))).encounterAt).toEqual(["pim-landing"]);
    expect((await slugs(ref("critter", "pebble-guppy"))).encounterAt).toBeUndefined();
    expect(await getBacklinks(ref("islet", "minnow-shallows"))).toEqual([]);
  });

  it("returns no groups for an entity nothing references", async () => {
    expect(await getBacklinks(ref("neighbor", "zuzu"))).toEqual([]);
  });
});

describe("search", () => {
  it("groups results by kind with hrefs", async () => {
    const groups = await search("stargazer", "eng");
    expect(groups.map((g) => g.kind)).toEqual(["furniture-set", "furniture", "recipe"]);
    expect(groups[0].results[0]).toMatchObject({
      kind: "furniture-set",
      href: "/furniture-sets/stargazer",
    });
    expect(groups[1].results[0]).toMatchObject({
      kind: "furniture",
      href: expect.stringMatching(/^\/furniture\/stargazer-/),
    });
  });

  it("ranks name prefixes first and honours perGroup", async () => {
    const [critters] = await search("moon", "eng");
    expect(critters.results[0].slug).toBe("moonfin-minnow");
    const limited = await search("a", "eng", { perGroup: 2 });
    expect(limited.every((g) => g.results.length <= 2)).toBe(true);
  });

  it("puts the best match first: names before descriptions", async () => {
    const groups = await search("star", "eng");
    const first = groups[0].results[0];
    expect(first.name.toLowerCase().startsWith("star")).toBe(true);
    const kinds = groups.map((g) => g.kind);
    expect(kinds.indexOf("neighbor")).toBeGreaterThan(0);
  });

  it("matches descriptions only from the start of a word", async () => {
    const names = (await search("moo", "eng")).flatMap((g) => g.results.map((r) => r.slug));
    expect(names).toContain("moonfin-minnow");
    expect(names).not.toContain("driftwood");
  });

  it("matches and returns localized names", async () => {
    const groups = await search("モチ", "jpn");
    expect(groups[0].results[0]).toMatchObject({ slug: "mochi", name: "モチ" });
    const english = await search("mochi", "jpn");
    expect(english[0].results[0].name).toBe("モチ");
  });

  it("returns nothing for an empty query", async () => {
    expect(await search("   ", "eng")).toEqual([]);
  });
});

describe("listUpdates", () => {
  it("returns resolved updates, newest first", async () => {
    const updates = await listUpdates();
    expect(updates).toHaveLength(8);
    const dates = updates.map((u) => u.date);
    expect(dates).toEqual([...dates].sort().reverse());
    expect(updates.every((u) => u.target.id === u.entity.id)).toBe(true);
    expect(await listUpdates({ limit: 3 })).toHaveLength(3);
  });
});

describe("helpers", () => {
  it("localize falls back to English", () => {
    expect(localize({ eng: "Koi", jpn: "コイ" }, "jpn")).toBe("コイ");
    expect(localize({ eng: "Koi" }, "jpn")).toBe("Koi");
    expect(localize(undefined, "eng")).toBe("");
  });

  it("placeholder art is deterministic and covers every entity", () => {
    for (const entity of Object.values(FIXTURES).flat()) {
      const art = placeholderArt(entity);
      expect(art).toEqual(placeholderArt(entity));
      expect(GLYPHS).toContain(art.glyph);
    }
  });

  it("draws each entry as what it is", () => {
    const glyphOf = (kind: EntityKind, slug: string) => {
      const entity = FIXTURES[kind].find((e) => e.slug === slug);
      return entity ? placeholderArt(artSource(entity)) : null;
    };
    expect(glyphOf("critter", "glassy-eel")?.glyph).toBe("eel");
    expect(glyphOf("critter", "honeybell-bee")?.glyph).toBe("bee");
    expect(glyphOf("critter", "thistle-beetle")?.glyph).toBe("beetle");
    expect(glyphOf("critter", "crystal-snail")?.glyph).toBe("snail");
    expect(glyphOf("furniture", "driftwood-bench")?.glyph).toBe("bench");
    expect(glyphOf("forage", "driftwood")?.glyph).toBe("log");
    expect(glyphOf("planetoid", "clover-hollow")).toMatchObject({ biome: "meadow", a: "leaf" });
    expect(glyphOf("planetoid", "amber-dunes")).toMatchObject({ biome: "desert", a: "amber" });
    expect(glyphOf("recipe", "stargazer-bed-recipe")?.inner?.glyph).toBe("bed");
  });

  it("numbers every entry once within its section", () => {
    for (const kinds of Object.values(SEGMENT_KINDS)) {
      const numbers = kinds.flatMap((kind) => FIXTURES[kind].map((e) => e.catalogNo));
      expect(numbers).toEqual(numbers.map((_, i) => i + 1));
    }
    const koi = FIXTURES.critter.find((e) => e.slug === "starlit-koi");
    expect(koi && catalogCode(koi)).toBe("G-003");
  });
});
