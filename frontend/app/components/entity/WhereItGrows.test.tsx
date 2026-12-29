import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
  useRouter: () => ({}),
  usePathname: () => "/",
}));
vi.mock("./HoverCard", () => ({ HoverCard: ({ children }: { children: ReactNode }) => <>{children}</> }));

import eng from "@/messages/eng.json";
import { ItemStatus } from "@/app/components/tools/VoyageGuide";
import { articleFor, isletMapHref, whereRefs, whereRole, type Where, type WhereSource } from "@/lib/where";
import type { Entity } from "@/types/game-data";
import { DropRows, GrowsHere, MinedHere, TreeRows, WhereCard } from "./WhereItGrows";

const MAP = "/starsea?zone=season-of-snowfall-h84&islet=snowspring-islet&item=welcoming-pine";
const named = (kind: "forage" | "islet" | "planetoid", slug: string, eng: string) => ({
  ref: { kind, id: `${kind}.${slug}`, slug },
  name: { eng },
});
const islet = (slug: string, name: string) => ({
  ...named("islet", slug, name),
  zone: { id: "season-of-snowfall-h84", title: { eng: "Hexia Zone H84" } },
  unlock: null,
  mapPath: MAP,
});
const nowhere = { places: [], planets: [], status: "unknown" as const };
const onIslets = {
  places: [islet("snowspring-islet", "Snowspring Islet"), islet("pinespring-islet", "Pinespring Islet")],
  planets: [],
  status: "islets" as const,
};
const onHexia = { places: [], planets: [named("planetoid", "hexia", "Hexia")], status: "planet" as const };
const unnamed = { ...nowhere, status: "islets-unnamed" as const };
const tree = (slug: string, name: string, chance: number | null, found: Partial<WhereSource>): WhereSource => ({
  ...named("forage", slug, name),
  ...nowhere,
  chance,
  method: "chop",
  times: null,
  ...found,
});
const where = (more: Partial<Where>): Where => ({ droppedBy: [], drops: [], ...nowhere, mapPath: null, ...more });

const FROSTPINE = where({ droppedBy: [tree("welcoming-pine", "Welcoming Pine", null, onIslets)], ...onIslets, mapPath: MAP });
const FIR_WOOD = where({ droppedBy: [tree("fir", "Fir", 27, onHexia)], ...onHexia });
const TIMBER = where({
  droppedBy: [
    tree("apple-tree", "Apple Tree", 27, unnamed),
    tree("plum-tree", "Plum Tree", 27, onHexia),
    tree("hexian-flower-tree", "Hexian Flower Tree", null, onHexia),
  ],
  ...onHexia,
});
const BROKEN = where({
  droppedBy: Array.from({ length: 11 }, (_, at) => tree(`tree-${at}`, `Tree ${at}`, 63, onIslets)),
  ...onIslets,
  mapPath: MAP,
});
const PINE = where({
  drops: [
    { ...named("forage", "frostpine-wood", "Frostpine Wood"), chance: null },
    { ...named("forage", "broken-wood", "Broken Wood"), chance: 62.5 },
  ],
  ...onIslets,
  mapPath: MAP,
});
const deposit = (name: string, chance: number): WhereSource => ({
  ref: null,
  name: { eng: name },
  ...nowhere,
  chance,
  method: "mine",
  times: 5,
});
const IRON = where({ droppedBy: [deposit("Iron Deposit", 24), deposit("Pure Iron Deposit", 100)], ...onIslets, mapPath: MAP });

const pagesOf = (found: Where) =>
  new Map(
    whereRefs(found).map((ref) => {
      const slug = ref.id.split(".")[1];
      const name = slug.replace(/(^|-)(\w)/g, (_, dash, letter) => `${dash && " "}${letter.toUpperCase()}`);
      return [ref.id, { ...ref, slug, name: { eng: name }, description: {}, extra: [] } as unknown as Entity];
    }),
  );
const html = (node: ReactNode) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale={"eng" as never} messages={eng} timeZone="UTC">
      {node}
    </NextIntlClientProvider>,
  );
const text = (node: ReactNode) =>
  html(node).replace(/<[^>]*>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();
const card = (found: Where) => <WhereCard role={whereRole(found)!} where={found} entities={pagesOf(found)} />;

describe("which kind of page it is", () => {
  it("tells woods, trees and ores apart and leaves the rest alone", () => {
    expect([FROSTPINE, PINE, IRON, where({}), null].map(whereRole)).toEqual(["wood", "tree", "ore", null, null]);
  });

  it("builds the islet link and the article", () => {
    expect(isletMapHref("hexia-h83", "ashen-ore-islet")).toBe("/starsea?zone=hexia-h83&islet=ashen-ore-islet");
    expect([articleFor("Welcoming Pine"), articleFor("Apple Tree")]).toEqual(["a", "an"]);
  });
});

describe("the card at the top", () => {
  it("names the tree, both islets and the map for a wood", () => {
    expect(text(card(FROSTPINE))).toBe("Welcoming Pine Snowspring Islet and Pinespring Islet Show on the map");
    expect(html(card(FROSTPINE))).toContain(`href="${MAP.replaceAll("&", "&amp;")}"`);
  });

  it.each(["//elsewhere.test/map", "https://elsewhere.test", "javascript:alert(1)", "/\\elsewhere.test"])(
    "offers no map for an address outside the site (%s)",
    (mapPath) => {
      expect(html(card({ ...FROSTPINE, mapPath }))).not.toContain("elsewhere.test");
      expect(text(card({ ...FROSTPINE, mapPath }))).not.toContain("Show on the map");
    },
  );

  it("links a home planet and offers no map", () => {
    expect(text(card(FIR_WOOD))).toBe("Fir Hexia");
    expect(html(card(FIR_WOOD))).not.toContain("/starsea?");
  });

  it("points to the section when there are several trees", () => {
    expect(text(card(TIMBER))).toBe("Apple Tree , Plum Tree , and Hexian Flower Tree See where each one grows");
    expect(text(card(BROKEN))).toBe("11 kinds of tree");
    expect(html(card(BROKEN))).toContain('href="#where"');
  });

  it("shows the islets of a tree and of an ore", () => {
    for (const found of [PINE, IRON]) {
      expect(text(card(found))).toBe("Snowspring Islet and Pinespring Islet Show on the map");
    }
  });

  it("says so when the islets are not named", () => {
    expect(text(card({ ...PINE, ...unnamed, mapPath: null }))).toBe(
      "Grows on Starsea Islets. We don't know which ones yet.",
    );
  });
});

describe("the sections", () => {
  it("gives every tree its chance and its place, and leaves out an unknown chance", () => {
    const shown = text(<TreeRows where={TIMBER} entities={pagesOf(TIMBER)} />);
    expect(shown).toContain("Apple Tree 27% per drop Grows on Starsea Islets. We don't know which ones yet.");
    expect(shown).toMatch(/Hexian Flower Tree Hexia$/);
    expect(shown).not.toContain("0%");
  });

  it("shows islets with their zone and keeps the old anchor", () => {
    const shown = <GrowsHere where={PINE} entities={pagesOf(PINE)} />;
    expect(html(shown)).toContain('id="rel-onIslets"');
    expect(html(shown)).toContain('href="/islets/snowspring-islet"');
    expect(text(shown)).toContain("Hexia Zone H84");
  });

  it("lists drops with chances and deposits with how often they drop", () => {
    expect(text(<DropRows where={PINE} entities={pagesOf(PINE)} />)).toBe("Frostpine Wood Broken Wood 62.5% per drop");
    const labels = { deposit: "Deposit", chance: "Chance", times: "Times it drops" };
    const mined = text(<MinedHere where={IRON} entities={pagesOf(IRON)} labels={labels} />);
    expect(mined).toMatch(/Deposit Chance Times it drops .*Iron Deposit 24% 5 .*Pure Iron Deposit 100% 5/);
  });
});

describe("the line above the map", () => {
  const spot = (name: string) => ({ zone: "h84", islet: { name } as never });
  const status = (more: object) =>
    text(
      <ItemStatus
        match={{ slug: "x", name: "Welcoming Pine", tree: true, slugs: new Set(), islets: [spot("Snowspring Islet"), spot("Pinespring Islet")], ...more }}
        onShow={() => {}}
        onClear={() => {}}
      />,
    );

  it("names the islets as buttons and offers the whole map", () => {
    expect(status({})).toBe("Welcoming Pine grows on Snowspring Islet and Pinespring Islet . Show all islets");
    expect(status({ tree: false, name: "Iron Ore" })).toMatch(/^Iron Ore is found on /);
  });

  it("says when there is no islet", () => {
    expect(status({ name: "Fir", islets: [] })).toBe("We don't have an islet for Fir yet.");
  });
});
