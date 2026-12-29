import { describe, expect, it } from "vitest";
import eng from "@/messages/eng.json";
import { TOOL_LINKS } from "@/lib/tool-links";
import { ROUTE_SEGMENTS } from "@/lib/entity-links";
import type { Entity } from "@/types/game-data";
import { arranged, entityLinkCard, headline, topicScene } from "./link-card";
import { ART_PAGES, cardPageFor, guideArtFor, PAGE_ART, pageArtFor } from "./page-art";
import { directorySegment, pageCard } from "./pages";

const ICONS = "https://cdn.miracleparade.com/icons";
const ART = `${ICONS}/og/1`;

function entity(kind: Entity["kind"], fields: Record<string, unknown> = {}): Entity {
  return { id: `${kind}.1`, kind, slug: "x", icon: `${ICONS}/1_x.webp`, name: { eng: "X" }, ...fields } as unknown as Entity;
}

const card = (kind: Entity["kind"], fields?: Record<string, unknown>, pictures?: Parameters<typeof entityLinkCard>[2]) =>
  entityLinkCard(entity(kind, fields), "Name", pictures);

const backdropOf = (made: ReturnType<typeof card>) => made.backdrop.sources[0].replace(`${ART}/`, "");

describe("the card each kind of page gets", () => {
  it.each([
    ["recipe", {}, "backdrops/kitchen.jpg"],
    ["furniture", {}, "backdrops/room.jpg"],
    ["clothing", {}, "backdrops/wardrobe.jpg"],
    ["critter", { category: "fish" }, "backdrops/water.jpg"],
    ["critter", { category: "bug" }, "backdrops/omnidex.jpg"],
    ["crop", {}, "backdrops/omnidex.jpg"],
    ["forage", {}, "backdrops/omnidex.jpg"],
    ["currency", {}, "backdrops/night.jpg"],
    ["item", {}, "backdrops/kitchen.jpg"],
    ["planetoid", {}, "backdrops/planets.jpg"],
  ] as const)("draws the picture of a %s large beside its name %o", (kind, fields, backdrop) => {
    const made = card(kind, fields);
    expect(made.layout).toBe("side");
    expect(made.title).toBe("Name");
    expect(backdropOf(made)).toBe(backdrop);
    expect(made.subjects).toHaveLength(1);
    expect(made.subjects[0].sources).toEqual([`${ICONS}/full/1_x.png`, `${ICONS}/1_x.webp`]);
    expect(made.subjects[0].width).toBeGreaterThanOrEqual(540);
  });

  it("stands a posed character on a Neighbor page, and falls back to the portrait", () => {
    const posed = card("neighbor", { id: "neighbor.1010" });
    expect(posed.subjects).toMatchObject([{ sources: [`${ART}/characters/yunguo.webp`], placing: "standing" }]);
    const portrait = card("neighbor", { id: "neighbor.78007" });
    expect(portrait.subjects).toMatchObject([{ placing: "center", width: 540 }]);
  });

  it("shows the keeper of a shop, or three things from its shelf", () => {
    const kept = card("shop", { icon: undefined, keeper: { kind: "neighbor", id: "neighbor.3" } });
    expect(kept.subjects).toMatchObject([{ sources: [`${ART}/characters/glenn.webp`] }]);
    const shelf = ["a", "b", "c"].map((name) => `${ICONS}/${name}.webp`);
    expect(card("shop", { icon: undefined }, { shelf }).subjects).toHaveLength(3);
  });

  it("fills the card with the scene of a set, an islet or a Starsea Call pool", () => {
    const set = card("furniture-set", { icon: undefined, scene: { card: `${ICONS}/s-640.webp`, full: `${ICONS}/s.webp` } });
    expect(set).toMatchObject({ layout: "scene", markSide: "right", subjects: [] });
    expect(set.backdrop.sources).toEqual([`${ICONS}/s.webp`, `${ICONS}/s-640.webp`]);
    expect(card("islet")).toMatchObject({ layout: "scene", markSide: "right" });
    expect(card("banner")).toMatchObject({ layout: "scene", markSide: "left" });
  });

  it("lays out the pieces of a set that has no scene", () => {
    const pieces = Array.from({ length: 7 }, (_, at) => `${ICONS}/${at}.webp`);
    for (const kind of ["furniture-set", "outfit-set"] as const) {
      const made = card(kind, { icon: undefined }, { pieces });
      expect(made.layout).toBe("side");
      expect(made.subjects).toHaveLength(5);
    }
  });

  it("uses the art of its section when an entry has no picture at all", () => {
    expect(backdropOf(card("neighbor", { id: "neighbor.78010", icon: undefined }))).toBe("pages/npcs.jpg");
    expect(backdropOf(card("shop", { icon: undefined }))).toBe("pages/shops.jpg");
    expect(card("item", { icon: undefined }).title).toBe("Name");
  });

  it("keeps every arranged picture clear of the name", () => {
    for (let count = 1; count <= 5; count += 1) {
      const subjects = arranged(Array.from({ length: count }, (_, at) => `${ICONS}/${at}.webp`));
      expect(subjects).toHaveLength(count);
      for (const { x, width } of subjects) expect(x - width / 2).toBeGreaterThan(500);
    }
  });
});

describe("prepared art", () => {
  it("covers every directory, tool and main page with a title that exists", () => {
    const pages = [...ROUTE_SEGMENTS.map((segment) => `/${segment}`), ...TOOL_LINKS.map((tool) => tool.href), ...ART_PAGES];
    for (const href of pages) {
      const art = pageArtFor(href);
      expect(art, href).not.toBeNull();
      expect(PAGE_ART[art!], href).toBeDefined();
      const key = directorySegment(href) ? `nav.${directorySegment(href)}` : pageCard(href)?.title;
      if (href === "/") continue;
      const title = key?.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], eng);
      expect(typeof title, href).toBe("string");
    }
  });

  it("gives MiniCorner outfits their own card, not the home card", () => {
    expect(pageArtFor("/minicorner/outfits")).toBe("outfits");
  });

  it("shares the section card with numbered pages and player work", () => {
    expect(cardPageFor("/recipes/page/4")).toBe("/recipes");
    expect(cardPageFor("/minicorner/collections/abc")).toBe("/minicorner");
    expect(cardPageFor("/minicorner/abc123")).toBe("/minicorner");
    expect(cardPageFor("/minicorner/outfits")).toBe("/minicorner/outfits");
    expect(cardPageFor("/recipes/miracle-feast-stew")).toBe("/recipes/miracle-feast-stew");
    expect(cardPageFor("/nonsense/page/2")).toBe("/nonsense/page/2");
  });

  it("ignores names every object has", () => {
    expect(pageArtFor("constructor")).toBeNull();
    expect(guideArtFor("constructor")).toBeNull();
  });

  it("chooses a guide's islet by topic and keeps the choice", () => {
    expect(topicScene("how-to-unlock-terraforming", "art")).toBe("art/islet-88.webp");
    expect(topicScene("season-of-snowfall", "art")).toBe("art/islet-104.webp");
    expect(topicScene("cooking", "art")).toBe(topicScene("cooking", "art"));
  });
});

describe("guide and news names", () => {
  const games = ["P'tite Planète", "Petit Planet"];
  it.each([
    ["Petit Planet Beginner Guide: Day 1 Checklist and First Week Tips", "Beginner Guide"],
    ["Farming: How to Grow Crops", "Farming"],
    ["農業：大きな作物の育て方", "農業"],
    ["Agriculture : comment obtenir des cultures", "Agriculture"],
    ["Can You Trade in Petit Planet? Trading Racks and Gifting", "Can You Trade in Petit Planet?"],
    ["How to Make Noodles in Petit Planet (and Other Cooking Ingredients)", "How to Make Noodles in Petit Planet"],
    ["Petit Planet is out: launched worldwide", "Petit Planet is out"],
    ["Petit Planet - Cozy Cosmos Trailer", "Cozy Cosmos Trailer"],
    ["P'tite Planète : heure de la réinitialisation", "Heure de la réinitialisation"],
    ["Opens at 12:00", "Opens at 12:00"],
    ["Petit Planet", "Petit Planet"],
  ])("shortens %s", (title, short) => {
    expect(headline(title, games)).toBe(short);
  });
});
