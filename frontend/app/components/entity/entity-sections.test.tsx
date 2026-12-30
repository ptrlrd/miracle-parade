import { NextIntlClientProvider, createTranslator } from "next-intl";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DataColumn, DataMention, DataTable } from "@/lib/data-tables";
import type { Where } from "@/lib/where";
import eng from "@/messages/eng.json";

const world = vi.hoisted(() => ({
  mentions: [] as unknown[],
  tables: {} as Record<string, unknown>,
  where: null as unknown,
  backlinks: [] as unknown[],
  entities: [] as { id: string }[],
  sketches: [] as unknown[],
  account: "signedOut",
  pieceMentions: {} as Record<string, unknown[]>,
  ways: {} as Record<string, unknown>,
  listed: {} as Record<string, unknown[]>,
  source: null as string | null,
  locale: "eng",
  untranslated: [] as string[],
  messages: null as unknown,
}));

vi.mock("@/i18n/messages", async (original) => {
  const messages = await original<typeof import("@/i18n/messages")>();
  return {
    ...messages,
    hasOwnValue: (...[tree, path]: Parameters<typeof messages.hasOwnValue>) =>
      !world.untranslated.some((key) => path === key || path.startsWith(`${key}.`)) && messages.hasOwnValue(tree, path),
  };
});
vi.mock("next-intl/server", async () => {
  const { messagesFor } = await import("@/i18n/messages");
  const messages = () => messagesFor(world.locale as never);
  return {
    getLocale: async () => world.locale,
    getMessages: messages,
    getTranslations: async (namespace?: string) =>
      createTranslator({ locale: "eng", messages: await messages(), namespace: namespace as never, timeZone: "UTC" }),
  };
});
vi.mock("@/i18n/server-format", () => ({
  getSiteFormatter: async () => ({ number: (value: number) => value.toLocaleString("en-US") }),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
  useRouter: () => ({}),
  usePathname: () => "/",
}));
vi.mock("@/app/components/shell/PageMessages", () => ({ PageMessages: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("./HoverCard", () => ({ HoverCard: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  getBacklinks: async () => world.backlinks,
  getSiblings: async () => ({ prev: null, next: null }),
  getEntity: async () => null,
  listEntities: async (kind: string) => world.listed[kind] ?? [],
  resolveRef: async (ref: { id: string }) => world.entities.find((each) => each.id === ref.id) ?? null,
  resolveRefs: async (refs: { id: string }[]) => refs.flatMap((ref) => world.entities.filter((each) => each.id === ref.id)),
  resolveRefsInOrder: async (refs: unknown[]) => refs.map(() => null),
}));
vi.mock("@/lib/data-tables", async (original) => ({
  ...(await original<typeof import("@/lib/data-tables")>()),
  getDataMentions: async (id: string) => world.pieceMentions[id] ?? world.mentions,
  getDataTable: async (key: string) => world.tables[key] ?? null,
  getModelIndex: async () => new Set<string>(),
}));
vi.mock("@/app/components/account/account-store", () => ({ useAccount: () => ({ status: world.account }) }));
vi.mock("@/lib/furniture-index", async (original) => ({
  ...(await original<typeof import("@/lib/furniture-index")>()),
  furnitureSketches: async () => new Map(Object.entries(world.ways).map(([id, way]) => [id, { id, size: "1 × 1", way, source: world.source, set: null }])),
}));
vi.mock("@/lib/creature-index", async (original) => ({
  ...(await original<typeof import("@/lib/creature-index")>()),
  creatureSketches: async () => world.sketches,
}));
vi.mock("@/lib/where", async (original) => ({
  ...(await original<typeof import("@/lib/where")>()),
  getWhere: async () => world.where,
}));

import type { Entity } from "@/types/game-data";
import { EntityRoute } from "./EntityRoute";
import { EntityView } from "./EntityView";

vi.setConfig({ testTimeout: 60_000 });

interface Shown {
  title: string;
  body: string;
}

const html = (node: ReactNode): string =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale={world.locale as never} messages={(world.messages ?? eng) as never} timeZone="UTC">
      {node}
    </NextIntlClientProvider>,
  );
const text = (node: ReactNode): string =>
  html(node)
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

function elements(node: ReactNode): ReactElement<Record<string, ReactNode>>[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!isValidElement<Record<string, ReactNode>>(node)) return [];
  return [node, ...elements(node.props.children)];
}

const kindOf = (node: ReactElement) => (typeof node.type === "function" ? node.type.name : node.type);

async function page(entity: Partial<Entity>) {
  const all = elements(await EntityView({ entity: { description: {}, visibility: "public", extra: [], ...entity } as Entity }));
  const sections = all
    .filter((node) => node.type === "section")
    .map((node): Shown => {
      const [heading, body] = node.props.children as unknown as [ReactElement<{ title: string }>, ReactNode];
      return { title: heading.props.title, body: text(body) };
    });
  const lead = all.find((node) => kindOf(node) === "Para");
  const box = all.find((node) => kindOf(node) === "Infobox");
  const groups = (box?.props.groups ?? []) as unknown as { rows: { label: string; value: ReactNode }[] }[];
  return { sections, lead: lead ? text(lead) : "", rows: groups.flatMap((group) => group.rows) };
}

const column = (key: string, label: string, type: DataColumn["type"] = "text"): DataColumn => ({ key, label: { eng: label }, type });
const mention = (key: string, title: string, id: string, part: string, columns: DataColumn[], rows: DataMention["rows"]): DataMention => ({
  key,
  title: { eng: title },
  section: { id, title: { eng: part }, columns },
  rows,
});
const tableOf = ({ title, section, rows }: DataMention, more: DataMention["rows"] = []): DataTable => ({
  title,
  sections: [{ ...section, rows: [...rows, ...more] }],
});
const row = (label: string, value: string) => ({ label: { eng: label }, value: { eng: value } });

const seedColumns = [
  column("crop", "Crop"),
  column("seed", "Seed", "items"),
  column("stages", "Seedling stages", "number"),
];
const seeds = {
  id: "item.30213",
  slug: "tomato-seeds",
  kind: "item",
  name: { eng: "Tomato Seeds" },
  category: "farming",
  sellPrice: { value: 1 },
  contents: [],
  related: [],
} as Partial<Entity>;

const tree = {
  id: "forage.50349",
  slug: "mango-tree",
  kind: "forage",
  name: { eng: "Mango Tree" },
  locations: [],
  seasons: [],
  sellPrice: { value: 2 },
} as Partial<Entity>;
const treeCell = [{ ref: "forage.50349", name: { eng: "Mango Tree" } }];
const chopping = mention(
  "growth-stages",
  "Growth stages",
  "chopping",
  "Chopping drops",
  [column("plant", "Tree", "items"), column("drop", "Drop", "items"), column("chance", "Chance (%)", "number")],
  [{ plant: treeCell, drop: [{ name: { eng: "Broken Wood" } }], chance: 63 }],
);
const shaking = mention(
  "drops",
  "Drops",
  "tree-shaking",
  "Shaking fruit trees",
  [column("tree", "Tree", "items"), column("item", "Drop", "items"), column("chance", "Chance")],
  [
    { tree: treeCell, item: [{ name: { eng: "Mango" } }], chance: { eng: "99.9%" } },
    { tree: treeCell, item: [{ name: { eng: "Dough" } }], chance: { eng: "0.1%" } },
  ],
);
const choppedWhere: Where = {
  droppedBy: [],
  drops: [{ ref: null, name: { eng: "Broken Wood" }, chance: 63 }],
  places: [],
  planets: [{ ref: null, name: { eng: "Taffeh" } }],
  status: "planet",
  mapPath: null,
};

const dress = {
  id: "clothing.60328",
  slug: "rose-latte-school-dress",
  kind: "clothing",
  name: { eng: "Rose Latte School Dress" },
  category: "dress",
  sellPrice: { value: 320 },
} as Partial<Entity>;
const shelf = (id: string, title: string, price: number, currency: string) =>
  mention(
    "shops",
    "Shops",
    id,
    title,
    [column("item", "Item", "items"), column("price", "Price", "number"), column("currency", "Currency"), column("limit", "Max per purchase", "number")],
    [{ item: [{ ref: "clothing.60328", name: { eng: "Rose Latte School Dress" } }], price, currency: { eng: currency }, limit: 10 }],
  );
const wardrobe = shelf("wardrobe", "Neighbor Wardrobe", 1070, "Neighbor Outfit Token");

describe("sections of an entry page", () => {
  beforeEach(() => {
    world.mentions = [];
    world.tables = {};
    world.where = null;
    world.backlinks = [];
    world.entities = [];
    world.sketches = [];
    world.account = "signedOut";
    world.ways = {};
    world.pieceMentions = {};
    world.listed = {};
    world.source = null;
    world.locale = "eng";
    world.untranslated = [];
    world.messages = eng;
  });

  describe("a furniture set", () => {
    const fence = { id: "furniture.1", slug: "fence", kind: "furniture", name: { eng: "Fence" }, category: "decor", size: { value: null }, sellPrice: { value: null }, setTheme: { value: null } } as unknown as Partial<Entity>;
    const call = { type: "source", label: "Durch Ruf", short: { key: "starseaCall" } };
    beforeEach(() => {
      const ids = [1, 2, 3].map((n) => `furniture.${n}`);
      world.entities = ids.map((id) => ({ id, slug: id, kind: "furniture", name: { eng: id }, description: {} })) as never;
      world.mentions = [mention("furniture-sets", "Sets", "sets", "Sets", [column("pieces", "Pieces", "items")], [{ set: { eng: "Star" }, pieces: ids.map((ref) => ({ ref, name: {} })) }])];
      world.ways = { "furniture.1": { type: "craft" }, "furniture.2": call, "furniture.3": call };
    });

    it("names the one source the other pieces share and keeps the found count from a signed-out visitor", async () => {
      const { sections } = await page(fence);
      expect(sections[0].body).toMatch(/^3 pieces: 1 crafted, 2 from Starsea Call furniture\.2/);
      expect(sections[0].body).not.toContain("found");
    });

    it("says in one line that the whole set comes from one chest instead of listing it again", async () => {
      const chest = "Hexia Starsea Voyage Surprise Chest";
      world.ways = Object.fromEntries(["furniture.1", "furniture.2", "furniture.3"].map((id) => [id, { type: "craft" }]));
      world.source = chest;
      const { sections } = await page({ ...fence, sources: { value: [{ type: "chest", label: { eng: `${chest} (Chance)` } }] } } as Partial<Entity>);
      expect(sections).toHaveLength(1);
      expect(sections[0].body).toMatch(/^All 3 pieces are crafted; the recipe cards come from Hexia Starsea Voyage Surprise Chest \./);
      expect(sections[0].body).not.toContain("whole set comes from");
    });

    it("makes one statement when only some pieces of a one-source set come as recipe cards", async () => {
      world.source = "Starsea Call";
      const { sections } = await page({ ...fence, sources: { value: [{ type: "starsea-call", label: { eng: "Starsea Call" } }] } } as Partial<Entity>);
      expect(sections[0].body).toMatch(/^The whole set comes from Starsea Call \./);
      expect(sections[0].body).not.toMatch(/crafted|pieces:/);
    });

    it("names the Neighbor who gives the recipe cards", async () => {
      world.ways = Object.fromEntries(["furniture.1", "furniture.2", "furniture.3"].map((id) => [id, { type: "craft" }]));
      world.source = "Gift from Isaki";
      world.listed = { neighbor: [{ id: "neighbor.1", slug: "isaki", kind: "neighbor", name: { eng: "Isaki" }, lovedGifts: [], likedGifts: [] }] };
      const { sections } = await page({ ...fence, sources: { value: [{ type: "neighbor", label: { eng: "Gift from Isaki" } }] } } as Partial<Entity>);
      expect(sections[0].body).toMatch(/^All 3 pieces are crafted; the recipe cards come from Isaki \./);
    });

    it("shows the found count to a signed-in player", async () => {
      world.account = "signedIn";
      const { sections } = await page(fence);
      expect(sections[0].body).toMatch(/2 from Starsea Call · – of 3 found/);
    });

    it("speaks of other sources when they differ and never cuts a source name", async () => {
      world.ways["furniture.3"] = { type: "source", label: "Omnidex Reward" };
      const { sections } = await page(fence);
      expect(sections[0].body).toContain("3 pieces: 1 crafted, 2 from other sources");
      const all = elements(await EntityView({ entity: { description: {}, visibility: "public", extra: [], ...fence } as Entity }));
      const set = html(all.find((node) => node.props.id === "set"));
      const fact = /<span class="([^"]*)">Omnidex Reward</.exec(set)?.[1] ?? "line-clamp";
      expect(fact).not.toMatch(/line-clamp|truncate/);
    });
  });

  it("puts how to get an outfit set at the top and says when the wardrobe sells only some of it", async () => {
    const wear = [1, 2].map((n) => ({ id: `clothing.${n}`, slug: `c-${n}`, kind: "clothing", name: { eng: `Piece ${n}` }, description: {}, extra: [row("Obtained from", "Giftarium")] }));
    world.entities = wear as never;
    world.pieceMentions = { "clothing.1": [{ ...wardrobe, rows: [{ ...wardrobe.rows[0], item: [{ ref: "clothing.1", name: {} }] }] }], "clothing.2": [] };
    const set = { id: "outfit-set.1", slug: "s", kind: "outfit-set", name: { eng: "Set" }, pieces: wear.map(({ id }) => ({ kind: "clothing", id })) };
    const all = elements(await EntityView({ entity: { description: {}, visibility: "public", extra: [], ...set } as unknown as Entity }));
    const facts = all.find((node) => kindOf(node) === "FactStrip")?.props.facts as unknown as { label: string; value: ReactNode }[];
    expect(facts.map((fact) => [fact.label, text(fact.value)])).toEqual([
      ["How to get", "2 pieces: Giftarium"],
      ["To dress a Neighbor", "1,070 Neighbor Outfit Tokens for 1 of the 2 pieces at the Neighbor Wardrobe"],
    ]);
  });

  describe("where a creature or flower is found", () => {
    const starsea = { id: "planetoid.starsea", slug: "starsea", kind: "planetoid", name: { eng: "Starsea Islets" }, biome: "unknown", unlock: { value: null }, description: {} };
    const hexia = { ...starsea, id: "planetoid.hexia", slug: "hexia", name: { eng: "Hexia" } };
    const islet = (name: string) => ({ id: `islet.${name}`, slug: name.toLowerCase(), kind: "islet", name: { eng: name }, description: {}, unlock: { value: null } });
    const zone = (id: string, title: string, rows: [string, string][]) =>
      mention("islets", "Islets", id, title, [column("islet", "Islet")], rows.map(([name, unlock]) => ({ islet: { eng: name }, unlock: { eng: unlock } })));
    const koi = (biomes: string[]) =>
      ({
        id: "critter.1", slug: "koi", kind: "critter", name: { eng: "Koi" }, category: "fish", rarity: { value: 1 }, sellPrice: { value: null }, cooksInto: [],
        spawn: [{ biomes: biomes.map((id) => ({ kind: "planetoid", id })) }],
      }) as unknown as Partial<Entity>;
    const render = async (entity: Partial<Entity>) => {
      const all = elements(await EntityView({ entity: { description: {}, visibility: "public", extra: [], ...entity } as Entity }));
      const facts = all.filter((node) => kindOf(node) === "FactStrip").flatMap((node) => node.props.facts as unknown as { label: string; value: ReactNode }[]);
      const where = all.find((node) => node.props.id === "where");
      return { fact: facts.find((each) => each.label === "Where")?.value, where, ids: all.filter((node) => node.type === "section").map((node) => node.props.id) };
    };
    const names = ["Bamboo", "Garlic", "Lakeheart", "Waterwheel"];
    beforeEach(() => {
      world.entities = [starsea, hexia];
      world.backlinks = [{ relation: "onIslets", entities: names.map(islet) }];
      world.mentions = [
        zone("hexia-h83", "Hexia Zone H83", [["Bamboo", "From the start"], ["Garlic", "From the start"], ["Lakeheart", "From the start"]]),
        zone("taffeh-t31", "Taffeh Zone T31", [["Waterwheel", "After landing on 8 different Islets"]]),
      ];
    });

    it("names two of four islets on top and lists all of them once, by zone, with only the special unlock rule", async () => {
      const { fact, where, ids } = await render(koi(["planetoid.starsea"]));
      expect(text(fact)).toBe("Bamboo , Garlic , and 2 more Show on the map");
      expect(html(fact)).toContain('href="#where"');
      expect(html(fact)).toContain('href="/starsea?zone=hexia-h83&amp;islet=bamboo"');
      expect(text(where)).toBe(
        "Where to find it Hexia Zone H83 3 Bamboo Garlic Lakeheart Taffeh Zone T31 1 Waterwheel After landing on 8 different Islets",
      );
      expect(html(where)).toContain('href="/starsea#taffeh-t31"');
      expect(ids).toEqual(["when", "where"]);
    });

    it("has no Where section when it would only repeat the one planet on top", async () => {
      world.mentions = [];
      world.backlinks = [];
      expect((await render(koi(["planetoid.hexia"]))).ids).toEqual(["when"]);
      world.entities = [starsea, { ...hexia, unlock: { value: { eng: "Reach level 5" } } }] as never;
      expect((await render(koi(["planetoid.hexia"]))).ids).toEqual(["when", "where"]);
    });

    it("lets a long unlock rule wrap instead of cutting it", async () => {
      const { where } = await render(koi(["planetoid.starsea"]));
      const rule = /<span class="([^"]*)">After landing on 8/.exec(html(where))?.[1] ?? "line-clamp";
      expect(rule).not.toMatch(/line-clamp|truncate/);
    });

    it("names the planets first when it also lives on them", async () => {
      const { fact, where } = await render(koi(["planetoid.hexia", "planetoid.starsea"]));
      expect(text(fact)).toMatch(/^Hexia and 4 islets/);
      expect(text(where)).toMatch(/^Where to find it Hexia Hexia Zone H83 3/);
    });

    it("says that the islets are not known yet instead of naming the Starsea as a place", async () => {
      world.mentions = [];
      world.backlinks = [];
      const { fact, where } = await render(koi(["planetoid.starsea"]));
      expect(text(fact)).toBe("Starsea Islets . We don't know which ones yet.");
      expect(text(where)).toContain("We don't know which ones yet.");
    });

    it("lists the islets of a flower once and opens the map on that flower", async () => {
      const flower = { ...tree, id: "forage.9", slug: "purple-stock", name: { eng: "Purple Stock" }, locations: [{ kind: "planetoid", id: "planetoid.starsea" }] };
      const { fact, ids } = await render(flower as Partial<Entity>);
      expect(html(fact)).toContain("item=purple-stock");
      expect(ids).toEqual(["where"]);
    });
  });

  describe("a page in another language", () => {
    const season = { id: "critter.1", slug: "koi", kind: "critter", name: { eng: "Koi", deu: "Goldkarpfen" }, category: "fish", rarity: { value: 1 }, sellPrice: { value: null }, cooksInto: [], spawn: [{ biomes: [], seasons: ["winter", "spring"] }] } as unknown as Partial<Entity>;
    const said = async () => {
      const all = elements(await EntityView({ entity: { description: {}, visibility: "public", extra: [], ...season } as Entity }));
      return all.find((node) => kindOf(node) === "YearStrip")?.props as unknown as { said: string; turnIn: string };
    };

    it("says a sentence that isn't translated wholly in English, month and season names included", async () => {
      world.locale = "deu";
      const { owns } = await import("@/i18n/voices").then(({ voices }) => voices("deu"));
      expect(owns("detail.yearStrip.outRun")).toBe(false);
      expect(await said()).toEqual({ seasons: ["winter", "spring"], said: "Out from December to May (winter and spring).", turnIn: "eng" });
    });

    it("keeps the translated islet lead instead of a new English one", async () => {
      world.locale = "deu";
      world.untranslated = ["detail.islet.in"];
      world.tables = { islets: { title: {}, sections: [{ id: "taffeh-t31", title: { eng: "Taffeh Zone T31" }, columns: [], rows: [{ islet: { eng: "Cactus Islet" } }] }] } };
      const islet = { id: "islet.1", slug: "cactus", kind: "islet", name: { eng: "Cactus Islet", deu: "Kaktusinsel" }, type: "ore", zone: { table: "islets", section: "taffeh-t31" }, unlock: { value: null }, creatures: [], specialties: [] };
      const all = elements(await EntityView({ entity: { description: {}, visibility: "public", extra: [], ...islet } as unknown as Entity }));
      expect(text(all.find((node) => kindOf(node) === "Para"))).toBe("Kaktusinsel ist eine Sterneninsel mit Erz im Sternenmeer.");
    });
  });

  it("shows no empty Details box to a signed-out visitor, and keeps the found count for a signed-in one", async () => {
    world.entities = [{ id: "clothing.1", slug: "c-1", kind: "clothing", name: { eng: "Piece" }, description: {}, extra: [row("Obtained from", "Giftarium")] }] as never;
    world.pieceMentions = { "clothing.1": [] };
    const set = { id: "outfit-set.1", slug: "s", kind: "outfit-set", name: { eng: "Set" }, pieces: [{ kind: "clothing", id: "clothing.1" }] };
    const boxes = async () => {
      const all = elements(await EntityView({ entity: { description: {}, visibility: "public", extra: [], ...set } as unknown as Entity }));
      const guarded = all.filter((node) => kindOf(node) === "WhenSignedIn").map((node) => html(node));
      return { guarded, jump: all.find((node) => kindOf(node) === "OnThisPage")?.props.phoneItem };
    };
    const out = await boxes();
    expect(out.guarded.join("")).toBe("");
    expect(out.jump).toBeUndefined();
    world.account = "signedIn";
    expect((await boxes()).guarded.join("")).toContain("details-title");
  });

  describe("an islet page", () => {
    const cactus = {
      id: "islet.cactus", slug: "cactus-islet", kind: "islet", name: { eng: "Cactus Islet" }, type: "specialty", galaxy: "taffeh",
      zone: { table: "islets", section: "taffeh-t31" }, unlock: { value: { eng: "From the start" } }, tiers: { eng: "Tier 1 55% · Tier 2 45%" },
      creatures: [], specialties: [{ kind: "forage", id: "forage.50362" }],
    };
    const lead = async (more: object) => {
      const all = elements(await EntityView({ entity: { description: {}, visibility: "public", extra: [], ...cactus, ...more } as unknown as Entity }));
      const box = all.find((node) => kindOf(node) === "Infobox");
      const labels = (box?.props.groups as unknown as { rows: { label: string }[] }[]).flatMap((group) => group.rows.map((each) => each.label));
      const tier = all.find((node) => node.type === "p" && text(node).startsWith("Which version"));
      return { said: text(all.find((node) => kindOf(node) === "Para")), tier, labels };
    };
    beforeEach(() => {
      world.tables = { islets: { title: {}, sections: [{ id: "taffeh-t31", title: { eng: "Taffeh Zone T31" }, columns: [], rows: [{ islet: { eng: "Cactus Islet" } }] }] } };
      world.entities = [{ id: "forage.50362", slug: "cactus", kind: "forage", name: { eng: "Cactus" }, description: {}, extra: [row("Type", "Tree")] } as never];
    });

    it("says where it is, when it opens, what to look for and how the version is picked", async () => {
      const { said, tier, labels } = await lead({});
      expect(said).toBe("Cactus Islet is a local specialty islet in Taffeh Zone T31 . It's open from the start. Look for Cactus .");
      expect(text(tier)).toBe("Which version you land on is down to chance: Tier 1 55%, Tier 2 45%. How tiers work");
      expect(html(tier)).toContain('href="/starsea#how-tiers-work"');
      expect(labels).not.toContain("Tier chances");
    });

    it("has no tier line when there is only one version", async () => {
      const { said, tier } = await lead({ tiers: { eng: "Tier 1 100%" }, unlock: { value: { eng: "After landing on 8 different Islets" } } });
      expect(tier).toBeUndefined();
      expect(said).toContain("It opens after you land on 8 different islets.");
    });

    it("lists what Surprise Chests of its own zone can drop, as chances, and never on an encounter islet", async () => {
      const chest = (zone: string) => `${zone} Starsea Voyage Surprise Chest (Chance)`;
      const piece = (id: string, name: string, extra: object[], sources: string[] = []) => ({
        id: `furniture.${id}`, slug: name.toLowerCase().replace(/ /g, "-"), kind: "furniture", name: { eng: name }, description: {}, extra,
        sources: { value: sources.map((label) => ({ type: "other", label: { eng: label } })) },
      });
      world.listed = {
        furniture: [
          piece("1", "Straw Table", [row("Obtained from", `Glenn's Goods; ${chest("Hexia")}`)]),
          piece("2", "Straw Chair", [], [chest("Hexia")]),
          piece("3", "Sun Lounger", [], [chest("Taffeh")]),
          piece("4", "Snow Art", [], [chest("Season of Snowfall")]),
          piece("5", "Shop Lamp", [row("Obtained from", "Glenn's Goods")]),
        ],
        forage: [{ id: "forage.1", slug: "pine-seed", kind: "forage", name: { eng: "Pine Seed" }, description: {}, extra: [row("Obtained from", chest("Season of Snowfall"))] }],
      };
      const chests = async (section: string, type = cactus.type) =>
        (await page({ ...cactus, type, specialties: [], zone: { table: "islets", section } } as unknown as Partial<Entity>)).sections.find(({ title }) => title === "From chests here")?.body;
      const line = "Each of these is a chance drop from the Surprise Chests in this zone.";
      expect(await chests("hexia-h83")).toBe(`${line} Straw Table Straw Chair`);
      expect(await chests("season-of-snowfall-h84")).toBe(`${line} Snow Art Pine Seed`);
      expect(await chests("taffeh-t31")).toBe(`${line} Sun Lounger`);
      expect(await chests("encounters", "encounter")).toBeUndefined();
      expect(await chests("hexia-h83", "encounter")).toBeUndefined();
      world.listed = {};
      expect(await chests("hexia-h83")).toBeUndefined();
    });

    it("introduces the Neighbor of an encounter islet with what they are best at", async () => {
      world.entities = [
        { id: "neighbor.1", slug: "msafiri", kind: "neighbor", name: { eng: "Msafiri" }, description: {}, birthday: { value: { month: 8, day: 8 } }, lovedGifts: [{ kind: "furniture", id: "furniture.1" }] },
        { id: "furniture.1", slug: "drum", kind: "furniture", name: { eng: "Drum" }, description: {} },
      ] as never;
      const level = (value: string) => ({ eng: value });
      world.tables["voyage-companions"] = {
        title: {},
        sections: [{
          id: "skills", title: {}, columns: [column("neighbor", "Neighbor", "items"), column("mining", "Mining"), column("woodcutting", "Woodcutting"), column("fishing", "Fishing")],
          rows: [{ neighbor: [{ ref: "neighbor.1", name: { eng: "Msafiri" } }], mining: level("Enthusiast"), woodcutting: level("Expert"), fishing: level("Expert") }],
        }],
      };
      const { sections } = await page({ ...cactus, type: "encounter", specialties: [], tiers: undefined, unlock: { value: null }, neighbor: { kind: "neighbor", id: "neighbor.1" } } as unknown as Partial<Entity>);
      expect(sections).toEqual([
        {
          title: "Meet Msafiri",
          body: "Msafiri Birthday August 8 Good at Fishing and Woodcutting Loves Drum How to invite Reach Bond Level 3 to invite Msafiri to move in. Everything about Msafiri",
        },
      ]);
    });
  });

  it("shows the seed facts on a seed page instead of a bare Crop grades heading", async () => {
    const crops = mention("crop-grades", "Crop grades", "crops", "Crops and seeds", seedColumns, [
      { crop: { eng: "Tomato" }, seed: [{ name: { eng: "Tomato Seeds" } }], stages: 2 },
    ]);
    world.tables = {
      "crop-grades": tableOf(crops, [{ crop: { eng: "Wheat" }, seed: [{ name: { eng: "Wheat Seeds" } }], stages: 1 }]),
    };
    const { sections } = await page(seeds);
    expect(sections).toEqual([{ title: "Crops and seeds", body: "Crop Tomato Seedling stages 2" }]);
  });

  it("says where to buy a seed, when it unlocks and what each grade it grows sells for", async () => {
    const tomato = (name: string, grade: string, price: number) => ({
      id: `crop.${price}`, slug: grade.toLowerCase(), kind: "crop", name: { eng: name }, description: {}, sellPrice: { value: price },
      extra: [row("Grown from", "Tomato Seeds"), row("Grade", grade), row("Growth", `Tomato Seeds → ${name} Plant`)],
    });
    world.listed = { crop: [tomato("Stunted Tomato", "Stunted", 12), tomato("Tomato", "Regular", 24)] };
    world.tables = { shops: tableOf(mention("shops", "Shops", "glenn-crop-seeds", "Glenn's Goods: Crop seeds", [], [{ item: [{ name: { eng: "Tomato Seeds" } }], price: 2, currency: { eng: "Dough" }, limit: 20 }])) };
    const { lead, sections } = await page({ ...seeds, extra: [row("Unlocked at", "Farming Skill Lv. 3")] });
    expect(lead).toContain("Buy them at Glenn's Goods for 2 Dough each, up to 20 per purchase. They unlock at Farming Skill Lv. 3.");
    expect(sections[0]).toEqual({
      title: "Grows into",
      body: "Stunted Tomato Stunted 12 Dough Tomato Regular 24 Dough Growth: Tomato Seeds → Tomato Plant",
    });
    const plain = await page({ ...seeds, extra: [] });
    expect(plain.lead).not.toContain("They unlock at");
  });

  it("keeps a reward list that names the seed next to other things", async () => {
    world.mentions = [
      mention("farming", "Farming guide", "levels", "Farming Skill levels", [column("reward", "Reward", "items")], [
        { reward: [{ name: { eng: "Composter" } }, { name: { eng: "Tomato Seeds" }, qty: 10 }] },
      ]),
    ];
    const { sections } = await page(seeds);
    expect(sections[0].body).toContain("Composter , Tomato Seeds ×10");
  });

  it("leaves out a table section and a note section that hold nothing", async () => {
    world.mentions = [
      mention("letters", "Letters", "all", "Letters", [column("subject", "Subject")], [{ item: [{ ref: "item.30213", name: {} }] }]),
      mention("voyage", "Voyage", "all", "Voyage", [column("item", "Item", "items")], [{ item: [{ ref: "item.30213", name: {} }] }]),
    ];
    const { sections } = await page({ ...seeds, notes: { eng: "## Empty\n\n## Tips\n\nWater daily." } });
    expect(sections.map((section) => section.title)).toEqual(["Tips"]);
  });

  it("shows flower breeding on the flower and not on the seed that grows it", async () => {
    const breeding = mention("flower-breeding", "Flower breeding", "colours", "Colors", [column("colour", "Flower", "items"), column("seed", "Seed", "items")], [
      { colour: [{ ref: "forage.1", name: { eng: "Rose" } }], seed: [{ ref: "item.30213", name: { eng: "Rose Seeds" } }] },
    ]);
    world.mentions = [breeding];
    const { sections } = await page(seeds);
    expect(sections).toEqual([]);
    const flower = elements(await EntityView({ entity: { description: {}, visibility: "public", extra: [], ...tree, id: "forage.1" } as Entity }));
    expect(flower.filter((node) => node.type === "section").map((node) => node.props.id)).toEqual(["data-flower-breeding"]);
  });

  it("tells what a tree gives when chopped from what it gives when shaken", async () => {
    world.mentions = [chopping, shaking];
    world.where = choppedWhere;
    const { sections } = await page(tree);
    const titles = sections.map((section) => section.title);
    expect(titles).toEqual(["Where it grows", "When you chop it", "When you shake it"]);
    expect(sections[1].body).toContain("Broken Wood 63% per drop");
    expect(sections[2].body).toContain("Mango 99.9%");
    const { rows } = await page({ ...tree, extra: [row("Shaking drops", "Mango 99.9%, Dough 0.1%"), row("Bears", "Mango")] });
    expect(rows.map((each) => each.label)).not.toContain("Shaking drops");
    expect(rows.map((each) => each.label)).toContain("Bears");
  });

  it("links a fruit that has its own page and counts its dishes, and leaves an unknown fruit as plain text", async () => {
    world.mentions = [chopping, shaking];
    world.where = choppedWhere;
    world.listed = { forage: [{ id: "forage.30161", slug: "mango", kind: "forage", name: { eng: "Mango" }, description: {}, cooksInto: [{ kind: "recipe", id: "recipe.1" }, { kind: "recipe", id: "recipe.2" }] }] };
    const linked = (await page(tree)).sections[2];
    expect(linked.body).toBe("Mango 99.9% Used in 2 dishes Dough 0.1%");
    world.listed = {};
    expect((await page(tree)).sections[2].body).toBe("Mango 99.9% Dough 0.1%");
  });

  it("puts the islets of a crop in one Where block next to how to grow it", async () => {
    const orchard = { id: "islet.orchard", slug: "orchard-islet", kind: "islet", name: { eng: "Orchard Islet" }, description: {}, unlock: { value: null } };
    world.backlinks = [{ relation: "onIslets", entities: [orchard] }];
    world.mentions = [mention("islets", "Islets", "taffeh-t31", "Taffeh Zone T31", [column("islet", "Islet")], [{ islet: { eng: "Orchard Islet" }, unlock: { eng: "From the start" } }])];
    const crop = { id: "crop.120180", slug: "dragon-fruit", kind: "crop", name: { eng: "Dragon Fruit" }, seasons: [], growthDays: { value: null }, regrows: { value: false }, seedPrice: { value: null }, sellPrice: { value: 12 } };
    const all = elements(await EntityView({ entity: { description: {}, visibility: "public", extra: [], ...crop } as unknown as Entity }));
    expect(all.filter((node) => node.type === "section").map((node) => node.props.id)).toEqual(["where", "grow"]);
    const facts = all.filter((node) => kindOf(node) === "FactStrip").flatMap((node) => node.props.facts as unknown as { label: string; value: ReactNode }[]);
    expect(text(facts.find((fact) => fact.label === "Found on")?.value)).toBe("Orchard Islet Show on the map");
  });

  it("groups the dishes an ingredient goes in by dish type, and keeps every dish on the page behind one button", async () => {
    const ids = Array.from({ length: 12 }, (_, at) => `recipe.${at + 1}`);
    world.entities = ids.map((id) => ({ id, slug: id, kind: "recipe", name: { eng: id }, description: {} }));
    const dishRow = (id: string, at: number) => ({ dish: [{ ref: id, name: {} }], type: { eng: at < 11 ? "Main Dish" : "Soup" }, category: { eng: at === 0 ? "Secret" : "Simple" }, ...(at === 0 ? {} : { chef: at }) });
    world.tables = { cooking: { title: {}, sections: [{ id: "dishes", title: {}, columns: [], rows: ids.map(dishRow) }] } };
    const { sections } = await page({ ...tree, cooksInto: ids.map((id) => ({ kind: "recipe", id })) } as Partial<Entity>);
    const body = sections.find((section) => section.title === "Dishes it can go in")?.body ?? "";
    expect(body).toMatch(/^Main Dish 11 recipe\.2 Chef Level 1 recipe\.3 Chef Level 2/);
    expect(body).toContain("recipe.1 Secret recipe Soup 1 recipe.12 Chef Level 11 Show all 12");
  });

  it("keeps the plain title when a drops table is about something else", async () => {
    world.mentions = [mention("drops", "Drops", "ground-objects", "Things on the ground", [column("object", "Object"), column("item", "Drop", "items")], [
      { object: { eng: "Clam" }, item: [{ name: { eng: "Pearl" } }] },
      { object: { eng: "Clam" }, item: [{ name: { eng: "Shell" } }] },
    ])];
    const { sections } = await page(tree);
    expect(sections.map((section) => section.title)).toEqual(["Drops"]);
  });

  it("says where the player gets a piece and that the wardrobe sells it for Neighbors", async () => {
    world.mentions = [wardrobe];
    const { lead } = await page({ ...dress, extra: [row("Obtained from", "Loomix Mart")] });
    expect(lead).toContain(
      "How to get: Loomix Mart. For your Neighbors, it's sold at the Neighbor Wardrobe for 1,070 Neighbor Outfit Tokens (up to 10 per purchase).",
    );
    expect(lead).not.toContain("Sold at Neighbor Wardrobe");
  });

  it("keeps the player's shop first and does not repeat it as a plain source", async () => {
    world.mentions = [wardrobe, shelf("glenn-tops", "Glenn's Goods: Tops and dresses", 900, "Dough")];
    const { lead } = await page({ ...dress, extra: [row("Obtained from", "Glenn's Goods")] });
    expect(lead).toMatch(/Sold at Glenn's Goods for 900 Dough.*\. For your Neighbors, it's sold at the Neighbor Wardrobe/);
    expect(lead).not.toContain("How to get");
  });

  it("adds up what every recipe needs of a material and links the finished piece, biggest amount first", async () => {
    const made = (n: number, name: string) => ({ id: `furniture.${n}`, slug: name.toLowerCase(), kind: "furniture", name: { eng: name }, description: {} });
    const card = (n: number, qty: number) => ({
      id: `recipe.${n}`, slug: `card-${n}`, kind: "recipe", name: { eng: `Card ${n}` }, output: { kind: "furniture", id: `furniture.${n}` },
      materials: [{ item: { kind: "forage", id: "forage.50349" }, qty }],
    });
    world.entities = [made(1, "Bench"), made(2, "Bridge"), made(3, "Anvil")];
    world.backlinks = [{ relation: "usedIn", entities: [card(1, 5), card(2, 30), card(3, 5)] }];
    const { sections } = await page(tree);
    expect(sections).toEqual([
      { title: "Used in recipes", body: "Used in 3 recipes. Crafting each one once takes 40 Mango Tree. Bridge ×30 Anvil ×5 Bench ×5" },
    ]);
  });

  it("reads right when the source is a phrase instead of a place", async () => {
    const { lead } = await page({ ...dress, extra: [row("Obtained from", "Redeemed at Giftarium")] });
    expect(lead).toContain("How to get: Redeemed at Giftarium.");
  });

  it("calls a dish without listed ingredients a dish, not a crafting recipe", async () => {
    const recipe = { kind: "recipe", slug: "x", materials: [], outputQty: 1, unlock: { value: null } } as Partial<Entity>;
    const feast = await page({ ...recipe, id: "recipe.2040020", name: { eng: "Miracle Feast Stew" } });
    expect(feast.lead).toBe("Miracle Feast Stew is a dish you can cook.");
    const card = await page({ ...recipe, id: "recipe.112519", name: { eng: "Inspo Card" } });
    expect(card.lead).toBe("Inspo Card is a crafting recipe.");
  });

  describe("a Neighbor page", () => {
    const harpeno = {
      id: "neighbor.1017", slug: "harpeno", kind: "neighbor", role: "neighbor", name: { eng: "Harpeno" },
      birthday: { value: null }, unlock: { value: { eng: "Meet Harpeno on Patrol Crossing Islet." } },
      lovedGifts: [{ id: "furniture.1829", kind: "furniture" }, { id: "recipe.2010068", kind: "recipe" }, { id: "forage.1", kind: "forage" }], likedGifts: [],
      likedTags: { value: ["material:wood"] }, dislikedTags: { value: ["material:glass"] },
    } as unknown as Partial<Entity>;
    const charger = { id: "furniture.1829", slug: "ev-charging-station", kind: "furniture", name: { eng: "EV Charging Station" }, description: {}, sellPrice: { value: null } };
    const stew = { id: "recipe.2010068", slug: "carapulcra-stew", kind: "recipe", name: { eng: "Carapulcra Stew" }, description: {}, extra: [row("Ingredients", "Meat Dish (Rare) + Grains")] };

    const apple = { id: "forage.1", slug: "apple", kind: "forage", name: { eng: "Apple" }, description: {}, sellPrice: { value: null }, extra: [row("Grows on", "Apple Tree")] };

    it("opens with the loved gifts and one line each on how to get them", async () => {
      world.entities = [charger, stew, apple] as never;
      world.listed = { shop: [{ id: "shop.1", slug: "glenn-s-goods", kind: "shop", name: { eng: "Glenn's Goods" }, stock: { table: "shops", prefix: "glenn" } }] };
      world.tables = {
        shops: tableOf(mention("shops", "Shops", "glenn-daily", "Glenn's Goods Daily: Furniture", [], [{ item: [{ ref: "furniture.1829", name: {} }], price: 230, currency: { eng: "Dough" } }])),
      };
      const { sections } = await page(harpeno);
      expect(sections.map((section) => section.title)).toEqual(["Gift tastes", "How to meet"]);
      expect(sections[0].body).toContain("EV Charging Station Glenn's Goods, 230 Dough");
      expect(sections[0].body).toContain("Carapulcra Stew Cook: Meat Dish (Rare) + Grains");
      expect(sections[0].body).toContain("Apple Found: Apple Tree");
    });

    it("has no gift section for a character without tastes", async () => {
      const { sections } = await page({ ...harpeno, lovedGifts: [], likedTags: { value: [] }, dislikedTags: { value: [] } } as Partial<Entity>);
      expect(sections.map((section) => section.title)).toEqual(["How to meet"]);
    });
  });

  it("puts who would like a piece in one section and drops the plain Loved by list", async () => {
    world.listed = {
      neighbor: [
        { id: "neighbor.1", slug: "fan", kind: "neighbor", catalogNo: 1, name: { eng: "Fan" }, lovedGifts: [{ id: "furniture.7" }], likedGifts: [], likedTags: { value: ["color:white"] }, dislikedTags: { value: ["material:metal"] } },
        { id: "neighbor.2", slug: "critic", kind: "neighbor", catalogNo: 2, name: { eng: "Critic" }, lovedGifts: [], likedGifts: [], likedTags: { value: ["style:sporty"] }, dislikedTags: { value: ["material:metal"] } },
        { id: "neighbor.3", slug: "torn", kind: "neighbor", catalogNo: 3, name: { eng: "Torn" }, lovedGifts: [], likedGifts: [], likedTags: { value: ["color:white"] }, dislikedTags: { value: ["material:metal"] } },
      ],
    };
    world.backlinks = [{ relation: "lovedBy", entities: world.listed.neighbor.slice(0, 1) }];
    const { sections } = await page({
      id: "furniture.7", slug: "charger", kind: "furniture", name: { eng: "Charger" }, category: "decor", size: { value: null }, sellPrice: { value: null }, setTheme: { value: null },
      colors: { value: ["color:white"] }, materials: { value: ["material:metal"] }, styles: { value: ["style:sporty"] },
    } as unknown as Partial<Entity>);
    expect(sections.map((section) => section.title)).toEqual(["Who would like it as a gift"]);
    expect(sections[0].body).toMatch(/Loves it 1 Fan Dislikes it 1 Critic Dislikes: metal$/);
    expect(sections[0].body).not.toContain("Torn");
  });

  it("leaves out the Details box when a character has neither facts nor a model", async () => {
    const all = elements(
      await EntityView({
        entity: { description: {}, visibility: "public", extra: [], id: "neighbor.80002", slug: "civilla", kind: "neighbor", role: "npc", name: { eng: "Civilla" }, birthday: { value: null }, unlock: { value: null }, lovedGifts: [], likedGifts: [] } as unknown as Entity,
      }),
    );
    expect(all.some((node) => kindOf(node) === "Infobox")).toBe(false);
  });

  it("opens a link to this site as a page of this site", async () => {
    const { rows } = await page({ ...seeds, extra: [{ ...row("Where you spend it", "Shops"), href: "https://miracleparade.com/shops" }] });
    expect(html(rows.find((each) => each.label === "Spent on")?.value)).toContain('href="/shops"');
  });

  it("draws dye colors with a readable name instead of printing their codes", async () => {
    const value = "1 dye area: #7A945D, #DAA46D. Starting colors by area: 1: #DAA46D.";
    const { rows } = await page({ ...seeds, extra: [row("Dye areas and colors", value)] });
    const dye = rows.find((each) => each.label === "Dye areas and colors")?.value;
    expect(text(dye)).toBe("1 dye area: Starting colors by area: 1:");
    const labels = [...html(dye).matchAll(/aria-label="([^"]*)"/g)].map((match) => match[1]);
    expect(labels).toEqual(["Color 1 of 2", "Color 2 of 2", "Color 2"]);
    expect(html(dye)).toContain('style="background-color:#7A945D"');
  });

  it("gives dye colors their own section with the starting color in words, the steps, the cost and where Color Cans are sold", async () => {
    const chair = { id: "furniture.1", slug: "chair", kind: "furniture", name: { eng: "Chair" }, category: "decor", size: { value: null }, sellPrice: { value: null }, setTheme: { value: null } } as unknown as Partial<Entity>;
    world.mentions = [mention("furniture-dyeing", "Dyeing", "dyeable", "Dyeable", [], [{ pieces: [] }])];
    world.tables = { "furniture-dyeing": { title: {}, sections: [{ id: "how-it-works", title: {}, columns: [], rows: [{ topic: { eng: "Cost" }, rule: { eng: "One Color Can." } }] }] },
      shops: { title: {}, sections: [{ id: "glenn-supplies", title: { eng: "Glenn's Goods: Supplies" }, columns: [], rows: [{ item: [{ name: { eng: "Color Can" } }], price: 20, currency: { eng: "Dough" } }] }] } };
    const value = "1 dye area, each with the same 2 colors: #7A945D, #DAA46D. Starting colors by area: 1: #DAA46D.";
    const { sections, rows } = await page({ ...chair, extra: [row("Dye areas and colors", value)] });
    expect(sections).toEqual([{ title: "Dye colors", body: "Area 1 Starting color How to dye it: Open the DIY Bench, pick Dye, then choose an area and a color. How furniture dyeing works Dye cost: One Color Can. Color Can: Sold at Glenn's Goods for 20 Dough." }]);
    expect(rows.map((each) => each.label)).toEqual(["Category", "Can be dyed"]);
  });

  describe("tools and their skins", () => {
    const tool = (id: string, name: string, more: object = {}) =>
      ({ id: `item.${id}`, slug: id, kind: "item", name: { eng: name }, category: "tool", sellPrice: { value: null }, contents: [], related: [], description: {}, extra: [], ...more }) as unknown as Entity;
    const base = tool("1", "Shovel", {
      description: { eng: "Tills soil." },
      related: [{ kind: "item", id: "item.2" }, { kind: "item", id: "item.3" }],
      extra: [row("Skins", "Foligree Shovel; Starry Night Shovel")],
    });
    const starry = tool("2", "Starry Night Shovel", {
      related: [{ kind: "item", id: "item.1" }],
      extra: [row("Obtained from", "Starsea Call: Astral Dreamseeker banner, or 20 Curio Cloth in its exchange"), row("Skin of", "Shovel")],
    });
    const lumenite = tool("3", "Lumenite Shovel", {
      extra: [row("Obtained from", "Neighbor Keepsakes: Rebella's Travel Pass, stage 1 (Season of Snowfall)"), row("Skin of", "Shovel")],
    });
    const banner = { id: "banner.1", slug: "astral-dreamseeker", kind: "banner", name: { eng: "Astral Dreamseeker" }, description: {}, extra: [] } as unknown as Entity;

    beforeEach(() => {
      world.entities = [base, starry, lumenite];
      world.listed = { item: [base, starry, lumenite], banner: [banner] };
      world.tables = {
        "ranks-and-collectibles": {
          title: {},
          sections: [
            { id: "tool-skins", title: {}, columns: [], rows: [starry, lumenite].map((skin) => ({ skin: { eng: skin.name.eng }, tool: { eng: "Shovel" } })) },
          ],
        },
      };
    });

    it("says what a tool does instead of its category, and lists each skin once with its source", async () => {
      const { sections, lead, rows } = await page(base);
      expect(lead).toBe("Tills soil.");
      expect(sections).toEqual([
        { title: "Skins", body: "Starry Night Shovel Starsea Call: Astral Dreamseeker Lumenite Shovel Rebella's Travel Pass, stage 1" },
      ]);
      expect(rows.map((each) => each.label)).toEqual(["Category"]);
    });

    it("names the base tool once on a skin's page and keeps the second way to get it in Details", async () => {
      const { sections, lead, rows } = await page(starry);
      expect(lead).toBe("Starry Night Shovel is a skin that changes the look of the Shovel .");
      expect(sections.map(({ title }) => title)).toEqual(["Other Shovel skins"]);
      expect(rows.map((each) => each.label)).toEqual(["Category", "Skin of", "Obtained from"]);
    });

    it("keeps the category sentence for a tool nobody described", async () => {
      expect((await page(tool("9", "Watering Can"))).lead).toBe("Watering Can is a tool.");
    });
  });

  it("does not put the size of a whole group of fish on one fish's page", async () => {
    world.mentions = [
      mention(
        "catching",
        "Catching",
        "fish",
        "Fish by shadow size and difficulty",
        [column("shadow", "Shadow size"), column("count", "Number of fish", "number"), column("fish", "Fish", "items")],
        [{ shadow: { eng: "Small" }, count: 13, fish: [{ ref: "critter.41010", name: { eng: "Rose Danio" } }, { name: { eng: "Zebrafish" } }] }],
      ),
    ];
    const { sections } = await page({
      id: "critter.41010",
      slug: "rose-danio",
      kind: "critter",
      name: { eng: "Rose Danio" },
      category: "fish",
      rarity: { value: 2 },
      sellPrice: { value: 37 },
      spawn: [],
      cooksInto: [],
    } as Partial<Entity>);
    expect(sections.map((section) => section.body)).toEqual(["Catching Shadow size Small"]);
  });

  it("shows an achievement as one line with its steps, linked to its row in the list", async () => {
    const tier = (at: number, count: number, points: number) => ({
      name: { eng: "Green Thumb" },
      goal: { eng: "Plant it" },
      tier: at,
      count,
      points,
      counts: [{ ref: "item.30213", name: { eng: "Tomato Seeds" } }],
    });
    world.mentions = [
      mention(
        "achievements",
        "Achievements",
        "g300",
        "Farming",
        [column("name", "Achievement"), column("goal", "Goal"), column("count", "Goal count", "number")],
        [tier(1, 20, 200), tier(2, 60, 300)],
      ),
    ];
    const { sections } = await page(seeds);
    expect(sections).toHaveLength(1);
    expect(sections[0].body).toContain("Green Thumb");
    expect(sections[0].body).toContain("Plant it");
    expect(sections[0].body).toContain("Tier 2: 60 for 300 points");
    expect(sections[0].body).toContain("500 points");
    expect(sections[0].body).toContain("Goal count");
    expect(sections[0].title).toBe("Achievement");
  });
});

describe("the map on an islet page", () => {
  const map = {
    version: 1,
    art: { light: "islet-maps/v1/light/orchard-islet.svg", dark: "islet-maps/v1/dark/orchard-islet.svg" },
    size: { w: 320, h: 320 },
    world: { minX: -10, maxX: 10, minZ: -10, maxZ: 10 },
    pixelsPerUnit: 16,
    surfaces: ["ground", "water"],
    floors: ["path"],
    levels: 3,
    features: ["waterfall"],
    landmarks: [
      { type: "sentinel", x: 2, z: 2 },
      { type: "sentinel", x: 2.2, z: 2 },
      { type: "crop", x: 3, z: 3, entity: { kind: "crop", id: "crop.dragon-fruit" } },
    ],
  };
  const pim = { id: "neighbor.pim", slug: "pim", kind: "neighbor", name: { eng: "Pim" }, description: {}, lovedGifts: [], birthday: { value: null } };
  const fruit = { id: "crop.dragon-fruit", slug: "dragon-fruit", kind: "crop", name: { eng: "Dragon Fruit", deu: "Drachenfrucht" } };
  const fish = { id: "critter.carp", slug: "carp", kind: "critter", category: "fish", name: { eng: "Carp" }, description: {}, spawn: [], sellPrice: { value: 5 }, rarity: { value: 1 } };
  const islet = {
    id: "islet.orchard-islet", slug: "orchard-islet", kind: "islet", name: { eng: "Orchard Islet", deu: "Obstgarteninsel" }, type: "crop",
    unlock: { value: null }, creatures: [{ kind: "critter", id: "critter.carp" }], specialties: [], notes: {}, map, spots: [],
    mapUp: { game: { degrees: 0, confirmed: false }, value: { degrees: 0, confirmed: false } },
  } as unknown as Partial<Entity>;
  const puzzle = { id: "puzzle-1", type: "puzzle", x: -5, z: -5, sure: true, note: { eng: "Empty plot" } };
  const star = { id: "m0123456789", type: "star", x: -8, z: 8, sure: false, tiers: [2, 3], seenOn: "2026-12-26" };
  const notes = { eng: "Bring a rod.\n\n## Islet puzzle\n\nPlant the last fruit." };
  const titles = async (over: object) => (await page({ ...islet, ...over } as Partial<Entity>)).sections.map(({ title }) => title);
  const markup = async (over: object) => {
    const all = elements(await EntityView({ entity: { description: {}, visibility: "public", extra: [], ...islet, ...over } as unknown as Entity }));
    return html(all.filter((node) => node.type === "section").map((node, at) => <div key={at}>{(node.props.children as unknown as ReactNode[])[1]}</div>));
  };

  beforeEach(() => {
    world.entities = [pim, fruit, fish];
    world.mentions = [];
    world.account = "signedOut";
  });

  it("comes first with an answer, after the Neighbor on an encounter, and last with terrain only", async () => {
    expect(await titles({ spots: [star] })).toEqual(["Map of Orchard Islet", "Featured creatures"]);
    expect(await titles({ notes })).toEqual(["Map of Orchard Islet", "Featured creatures", "Notes"]);
    expect(await titles({ type: "encounter", neighbor: { kind: "neighbor", id: "neighbor.pim" }, creatures: [] })).toEqual(["Meet Pim", "Map of Orchard Islet"]);
    expect(await titles({})).toEqual(["Featured creatures", "Map of Orchard Islet"]);
  });

  it("is not there at all for an islet without a map, and the puzzle note then stays a section", async () => {
    expect(await titles({ map: undefined, spots: undefined, notes })).toEqual(["Featured creatures", "Notes", "Islet puzzle"]);
  });

  it("keeps the puzzle spot off the map and out of the count until the help is opened", async () => {
    const page = await markup({ spots: [star, puzzle], notes });
    expect(page.match(/data-spot="/g)).toHaveLength(1);
    expect(page).toContain('data-spot="m0123456789"');
    expect(page.match(/Plant the last fruit\./g)).toHaveLength(1);
    expect(page).toMatch(/<details id="islet-puzzle"[^>]*>(?:(?!<\/details>).)*Plant the last fruit(?:(?!<\/details>).)*Empty plot/);
    expect(page).not.toMatch(/<details[^>]* open/);
    expect(page).not.toContain('aria-label="1. ');
    expect(text(<div dangerouslySetInnerHTML={{ __html: page.replace(/<details.*?<\/details>/, "") }} />)).not.toMatch(/puzzle/i);
  });

  it("calls every puzzle spot by the same plain name, whatever its note says", async () => {
    const notes = ["Empty plot for the last fruit", "Flower spot by the sentinel"];
    const marks = notes.map((note, at) => ({ ...puzzle, id: `puzzle-${at + 1}`, z: at, sure: at === 0, note: { eng: note } }));
    const over = { ...islet, spots: [...marks, star] };
    const all = elements(await EntityView({ entity: { description: {}, visibility: "public", extra: [], ...over } as unknown as Entity }));
    const view = all.find((node) => kindOf(node) === "IsletMapView")!;
    const labels = (view.props.helpSpots as unknown as { label: string }[]).map(({ label }) => label);
    expect(labels.toSorted()).toEqual(["Puzzle spot", "Puzzle spot, not confirmed yet"]);
    const names = (view.props.helpSpots as unknown as { row: ReactNode }[]).map(({ row }) => html(row).match(/<p[^>]*>(.*?)<\/p>/)?.[1]);
    expect(names).toEqual(["Puzzle spot", "Puzzle spot"]);
    expect(text(view.props.legend)).not.toMatch(/puzzle|plot|flower|fruit spot/i);
    const outside = (await markup(over)).replace(/<details.*?<\/details>/, "");
    for (const note of notes) expect(outside).not.toContain(note);
    expect(outside).not.toMatch(/puzzle/i);
  });

  it("puts imported puzzle help behind the control, and lets the written steps win", async () => {
    const helped = { map: { ...map, puzzleHelp: { eng: "Move the red piece." } }, spots: [star] };
    const page = await markup(helped);
    expect(page).toMatch(/<details id="islet-puzzle"(?:(?!<\/details>).)*Move the red piece\./);
    expect(page.match(/Move the red piece/g)).toHaveLength(1);
    expect(page).not.toMatch(/<details[^>]* open/);
    expect((await titles({ ...helped, spots: [] }))[0]).toBe("Map of Orchard Islet");
    const written = await markup({ ...helped, notes });
    expect(written).toContain("Plant the last fruit.");
    expect(written).not.toContain("Move the red piece");
  });

  it("shows the tilted map with the place in its own words, and keeps the top-down one behind the switch", async () => {
    const pictures = (end: string) => ({
      light: `islet-maps/v2-tilted/light/orchard-islet${end}.webp`,
      dark: `islet-maps/v2-tilted/dark/orchard-islet${end}.webp`,
    });
    const tilted = {
      art: pictures(""),
      art2x: pictures("-2x"),
      size: { w: 480, h: 240 },
      left: { x: 0, z: 0.05, at: 0.5 },
      top: { x: 0.05, y: 0, z: 0, at: 0.5 },
      sight: { x: 0, z: 1 },
      ground: { cell: 1, minX: -10, minZ: -10, heights: [0], rows: ["20a"] },
    };
    const page = await markup({ spots: [star], map: { ...map, tilted } });
    expect(page).toContain("/islet-maps/v2-tilted/dark/orchard-islet-2x.webp 2x");
    expect(page).not.toContain("/islet-maps/v1/");
    expect(page).toContain("Top-down");
    expect(page).toMatch(/data-map-view="tilted"/);
    expect(page).toMatch(/\[data-map-view=flat\][^>]*>Upper right of the map/);
    expect(page).toMatch(/\[data-map-view=tilted\][^>]*>Upper left of the map/);
    expect(page).toMatch(/data-spot="m0123456789"[^>]*style="left:90.00%;top:10.00%/);
    expect(await markup({ spots: [star] })).not.toContain("Top-down");
  });

  it("says nothing about a star that gives the puzzle away outside the help", async () => {
    const hidden = { ...star, id: "star-1", spoiler: true, note: { eng: "Under the lamp" } };
    const page = await markup({ spots: [hidden], map: { ...map, puzzleHelp: { eng: "Move the red piece." } } });
    const help = page.match(/<details id="islet-puzzle".*?<\/details>/)![0];
    expect(help).toContain("Wandering Star");
    expect(help).toContain("Under the lamp");
    expect(help).not.toMatch(/^<details[^>]* open/);
    expect(page.replace(help, "")).not.toMatch(/wandering|star-1|under the lamp|not confirmed|data-spot/i);
    expect(await markup({ spots: [hidden] })).toContain('<details id="islet-puzzle"');
  });

  it("names Wandering Stars on the closed and open help, only when it holds them", async () => {
    const puzzleHelp = { eng: "Move the red piece." };
    const link = async (spots: object[]) =>
      (await markup({ spots, map: { ...map, puzzleHelp } })).match(/<summary.*?<\/summary>/)![0];
    const withStars = "Show puzzle help and Wandering Stars (spoilers)";
    const hidden = { ...star, id: "star-1", spoiler: true };
    const summary = await link([puzzle, hidden]);
    expect(summary).toContain(withStars);
    expect(summary).toMatch(/group-open\/help:inline">Hide puzzle help and Wandering Stars</);
    for (const spots of [[], [star], [star, puzzle], [puzzle, { ...hidden, type: "chest" }]]) {
      const words = await link(spots);
      expect(words).toContain("Show puzzle help (spoilers)");
      expect(words).toMatch(/group-open\/help:inline">Hide puzzle help</);
      expect(words).not.toContain("Wandering Star");
    }
  });

  it("keeps the other stars in the open next to one that waits for the help", async () => {
    const page = await markup({ spots: [star, { ...star, id: "star-2", x: 5, spoiler: true }, { ...star, id: "star-3", x: 0, spoiler: false }] });
    expect([...page.matchAll(/data-spot="([^"]*)"/g)].map(([, id]) => id)).toEqual(["m0123456789", "star-3"]);
    expect(page.replace(/<details.*?<\/details>/, "")).not.toContain("star-2");
  });

  it("marks each unconfirmed star in its row and its name, with its own note", async () => {
    const stars = ["By the fence", "On the plaza"].map((note, at) => ({ id: `star-${at + 1}`, type: "star", x: at, z: -at, sure: false, note: { eng: note } }));
    const page = await markup({ spots: stars });
    expect(page.match(/aria-label="\d\. Wandering Star, not confirmed yet"/g)).toHaveLength(2);
    expect(page.match(/Not confirmed yet/g)).toHaveLength(2);
    expect(page).toContain("By the fence");
    expect(page).toContain("On the plaza");
  });

  it("names the place when a spot has no note, and lists what is known about it", async () => {
    const page = await markup({ spots: [star] });
    expect(page).toContain("Upper left of the map");
    expect(page).toContain("Tier 2 and Tier 3 · Seen on December 26, 2026 · Not confirmed yet");
    expect(page).toContain('aria-label="Wandering Star, not confirmed yet"');
    expect(page).toContain('href="#spot-m0123456789"');
  });

  it("links the Neighbor from the place where you meet them", async () => {
    const page = await markup({
      type: "encounter", neighbor: { kind: "neighbor", id: "neighbor.pim" },
      spots: [{ id: "neighbor-1", type: "neighbor", x: 0, z: 0, sure: true }],
    });
    expect(page).toContain('Where you meet <a href="/neighbors/pim">Pim</a>');
    expect(page).toContain('aria-label="Where you meet Pim"');
    expect(page).toContain("Middle of the map");
  });

  it("lists only what the map has, with how many, and warns while its direction is not confirmed", async () => {
    const page = await markup({});
    const words = text(<div dangerouslySetInnerHTML={{ __html: page }} />);
    expect(words).toMatch(/On this map Low to high ground Step up or down Paved floor Fresh water Waterfall Fabled Forest Sentinel ×2 Dragon Fruit/);
    expect(words).not.toMatch(/Deep sea|Building|Show puzzle help|Mark spots/);
    expect(words).toContain("This map may be turned");
    const settled = await markup({ mapUp: { game: null, value: { degrees: 90, confirmed: true } } });
    expect(settled).not.toContain("This map may be turned");
    expect(settled).toContain("rotate(90deg)");
  });

  it("falls back to English for whole sentences and keeps the names the game has", async () => {
    world.locale = "deu";
    const german = await markup({ spots: [star] });
    expect(german).toContain("Drachenfrucht");
    expect(german).toContain("Legendenwald-Wächter");
    expect(german).toContain("Map of Orchard Islet, seen from above");
    expect(german).not.toContain("Map of Obstgarteninsel");
    world.locale = "eng";
  });
});

describe("structured data of an entry page", () => {
  type Call = (props: unknown) => ReactNode | Promise<ReactNode>;
  const run = async (node: ReactElement) => await (node.type as Call)(node.props);

  it("names the page picture without claiming a size it does not know", async () => {
    const icon = "https://cdn.miracleparade.com/icons/30213_seed.webp";
    const lookup = Promise.resolve({ description: {}, visibility: "public", ...seeds, icon } as Entity);
    const resolved = elements(EntityRoute({ lookup })).find((node) => kindOf(node) === "Resolved")!;
    const crumbs = elements(await run(resolved)).find((node) => kindOf(node) === "Breadcrumbs")!;
    const script = html(await run(crumbs));
    expect(script).toContain('"primaryImageOfPage":{"@type":"ImageObject","url":"https://cdn.miracleparade.com/icons/full/30213_seed.png"}');
    expect(script).not.toMatch(/"(?:width|height)"/);
  });
});
