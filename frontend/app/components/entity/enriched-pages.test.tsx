import { NextIntlClientProvider, createTranslator } from "next-intl";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DataTable } from "@/lib/data-tables";
import eng from "@/messages/eng.json";

const world = vi.hoisted(() => ({
  mentions: [] as unknown[],
  tables: {} as Record<string, unknown>,
  where: null as unknown,
  backlinks: [] as unknown[],
  entities: [] as { id: string; kind: string }[],
  sketches: [] as [string, unknown][],
  locale: "eng",
  untranslated: [] as string[],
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
  getGuide: async () => null,
  listEntities: async (kind: string) => world.entities.filter((each) => each.kind === kind),
  resolveRef: async (ref: { id: string }) => world.entities.find((each) => each.id === ref.id) ?? null,
  resolveRefs: async (refs: { id: string }[]) => refs.flatMap((ref) => world.entities.filter((each) => each.id === ref.id)),
  resolveRefsInOrder: async (refs: { id: string }[]) => refs.map((ref) => world.entities.find((each) => each.id === ref.id) ?? null),
}));
vi.mock("@/lib/data-tables", async (original) => ({
  ...(await original<typeof import("@/lib/data-tables")>()),
  getDataMentions: async () => world.mentions,
  getDataTable: async (key: string) => world.tables[key] ?? null,
  getModelIndex: async () => new Set<string>(),
}));
vi.mock("@/app/components/account/account-store", () => ({ useAccount: () => ({ status: "signedOut" }) }));
vi.mock("@/lib/furniture-index", async (original) => ({
  ...(await original<typeof import("@/lib/furniture-index")>()),
  furnitureSketches: async () => new Map(world.sketches),
}));
vi.mock("@/lib/furniture-families", async (original) => {
  const families = await original<typeof import("@/lib/furniture-families")>();
  return {
    ...families,
    furnitureGroups: async () =>
      families.groupFurniture(world.entities.filter((each) => each.kind === "furniture") as never, null),
  };
});
vi.mock("@/lib/creature-index", async (original) => ({
  ...(await original<typeof import("@/lib/creature-index")>()),
  creatureSketches: async () => [],
}));
vi.mock("@/lib/where", async (original) => ({
  ...(await original<typeof import("@/lib/where")>()),
  getWhere: async () => world.where,
}));

import type { Entity } from "@/types/game-data";
import { EntityView } from "./EntityView";
import type { Fact } from "./lead-blocks";

vi.setConfig({ testTimeout: 60_000 });

const html = (node: ReactNode): string =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale={world.locale as never} messages={eng as never} timeZone="UTC">
      {node}
    </NextIntlClientProvider>,
  );
const plain = (markup: string) =>
  markup
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .replace(/ ([.,:]|'s)/g, "$1")
    .trim();

function elements(node: ReactNode): ReactElement<Record<string, ReactNode>>[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!isValidElement<Record<string, ReactNode>>(node)) return [];
  return [node, ...elements(node.props.children)];
}
const kindOf = (node: ReactElement) => (typeof node.type === "function" ? node.type.name : node.type);

async function view(entity: object) {
  const all = elements(await EntityView({ entity: { description: {}, visibility: "public", extra: [], notes: {}, ...entity } as unknown as Entity }));
  const lead = all.find((node) => kindOf(node) === "Para");
  const strip = (all.find((node) => kindOf(node) === "FactStrip")?.props.facts ?? []) as unknown as Fact[];
  const box = all.find((node) => kindOf(node) === "Infobox");
  const groups = (box?.props.groups ?? []) as unknown as { rows: { label: string; value: ReactNode }[] }[];
  const sections = all.filter((node) => node.type === "section");
  const allMarkup = html(all.filter((node) => node.type === "section" || node.type === "p").map((node, at) => <div key={at}>{node.props.children}</div>));
  const markup = (id: string) => {
    const section = sections.find((node) => node.props.id === id);
    return section ? html((section.props.children as unknown as ReactNode[])[1]) : "";
  };
  return {
    lead: lead ? plain(html(lead)) : "",
    leadMarkup: lead ? html(lead) : "",
    strip: strip.map((fact) => `${fact.label}: ${plain(html(fact.value))}`),
    stripMarkup: strip.map((fact) => html(fact.value)).join(""),
    details: groups.flatMap((group) => group.rows.map((row) => row.label)),
    type: plain(html(groups.flatMap((group) => group.rows).find((row) => row.label === "Type")?.value)),
    allMarkup,
    all: plain(allMarkup),
    ids: sections.map((node) => node.props.id as string),
    markup,
    body: (id: string) => plain(markup(id)),
  };
}

const row = (label: string, value: string) => ({ label: { eng: label }, value: { eng: value } });
const refOf = ({ kind, id }: { kind: string; id: string }) => ({ kind, id });
const make = (kind: string, id: string, name: string, more: object = {}) => ({
  id: `${kind}.${id}`,
  slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
  kind,
  name: { eng: name },
  description: {},
  extra: [],
  ...more,
});
const table = (sections: { id: string; rows: object[]; columns?: object[]; title?: object }[]): DataTable =>
  ({ title: { eng: "Table" }, sections: sections.map((section) => ({ title: { eng: section.id }, columns: [], ...section })) }) as unknown as DataTable;
const nothing = { value: null };

beforeEach(() => {
  world.mentions = [];
  world.tables = {};
  world.where = null;
  world.backlinks = [];
  world.entities = [];
  world.sketches = [];
  world.locale = "eng";
  world.untranslated = [];
});

describe("an ore page", () => {
  const ore = make("forage", "1", "Goldflux Ore", { locations: [], seasons: [], sellPrice: nothing });
  const mined = (name: string, chance: number) => ({ name: { eng: name }, chance, times: 5, method: "mine", ref: null, places: [], planets: [], status: "unknown" });
  const place = (name: string) => ({ ref: null, name: { eng: name }, zone: { id: "z", title: { eng: "Zone" } }, unlock: null, mapPath: "/starsea" });
  const where = (droppedBy: object[], islets: string[]) => ({ droppedBy, drops: [], places: islets.map(place), planets: [], status: "islets", mapPath: null });

  it("opens with what to break, what else drops it and where to look", async () => {
    world.where = where([mined("Iron Deposit", 1), mined("Goldflux Quartz Deposit", 100), mined("Goldflux Iron Deposit", 100)], ["A", "B", "C", "D", "E"]);
    expect((await view(ore)).lead).toBe(
      "Break a Goldflux Quartz Deposit or Goldflux Iron Deposit for Goldflux Ore: every hit drops it. Other deposits drop it 1% of the time at best. Look on A, B, C, and 2 more.",
    );
  });

  it("never promises every hit when no deposit is certain, and names no islet it does not know", async () => {
    world.where = where([mined("Iron Deposit", 75), mined("Chalcocite Deposit", 91.5)], []);
    expect((await view(ore)).lead).toBe("Break a Chalcocite Deposit for Goldflux Ore: each hit has a 91.5% chance.");
  });

  it("marks the sentences as English on a page they are not translated for", async () => {
    world.where = where([mined("Iron Deposit", 100)], ["A"]);
    world.locale = "deu";
    world.untranslated = ["where"];
    expect((await view(ore)).leadMarkup).toMatch(/<span lang="en"[^>]*>Break an Iron Deposit/);
  });
});

describe("how to get a craftable piece", () => {
  const stone = make("forage", "9", "Stone");
  const card = (extra: object[] = []) =>
    make("recipe", "1", "Inspo Card: Cart", { materials: [{ item: refOf(stone), qty: 2 }], output: { kind: "furniture", id: "furniture.1" }, outputQty: 1, unlock: nothing, extra });
  const cart = (extra: object[] = []) =>
    make("furniture", "1", "Cart", { category: "basic", size: nothing, sellPrice: nothing, setTheme: nothing, recipe: { kind: "recipe", id: "recipe.1" }, extra });
  const sold = (section: string, price: number) => ({
    key: "shops",
    title: { eng: "Shops" },
    section: { id: section, title: { eng: "Glenn's Goods: Furniture" }, columns: [] },
    rows: [{ item: [{ ref: "furniture.1", name: { eng: "Cart" } }], price, currency: { eng: "Dough" }, level: 2 }],
  });
  const glenn = make("shop", "glenns-goods", "Glenn's Goods", { slug: "glenns-goods", stock: { table: "shops", prefix: "glenn-" }, currencies: [] });

  it("names the shop first and never says the card source is unknown", async () => {
    world.entities = [card(), stone, glenn];
    world.mentions = [sold("glenn-furniture", 720)];
    const page = await view(cart());
    expect(page.strip[0]).toBe("How to get: Glenn's Goods, or craft it");
    expect(page.stripMarkup).toContain('href="#craft"');
    expect(page.lead).toContain("Sold at Glenn's Goods for 720 Dough (from shop level 2). Or craft it with its Inspo Card.");
    expect(page.body("craft")).not.toMatch(/Learned from|Unknown|don't know/);
  });

  it("keeps the whole line in one language when it is not translated yet", async () => {
    world.locale = "deu";
    world.entities = [card(), stone, { ...glenn, name: { eng: "Glenn's Goods", deu: "Glenns Güter" } } as (typeof world.entities)[number]];
    world.mentions = [sold("glenn-furniture", 720)];
    expect((await view(cart())).strip[0]).toMatch(/: Glenn's Goods, or craft it$/);
  });

  it("does not call a half-price offer the way to get it", async () => {
    world.entities = [card(), stone, glenn];
    world.mentions = [sold("glenn-offers", 360)];
    expect((await view(cart())).strip[0]).toBe("How to get: Inspo Card: Cart");
  });

  it("names a card source we know and stays silent when the piece says where it comes from", async () => {
    world.entities = [card([row("Obtained from", "Msafiri's Neighbor Events")]), stone];
    expect((await view(cart())).body("craft")).toContain("Learned from: Msafiri's Neighbor Events");
    world.entities = [card(), stone];
    expect((await view(cart([row("Obtained from", "Gift from Heyu")]))).body("craft")).not.toMatch(/Learned from|Unknown|You need/);
  });

  it("says plainly when nothing tells how to get it", async () => {
    world.entities = [card(), stone];
    expect((await view(cart())).body("craft")).toMatch(/You need its Inspo Card\. We don't know where the card comes from yet\.$/);
    const benchOnly = { ...cart(), sources: { value: [{ type: "crafting", label: { eng: "Crafting at the DIY Bench" } }] } };
    expect((await view(benchOnly)).body("craft")).toMatch(/We don't know where the card comes from yet\.$/);
  });
});

describe("Msafiri's request for furniture", () => {
  const fiber = { value: ["material:natural-fiber"] };
  const msafiri = make("neighbor", "1013", "Msafiri", { role: "neighbor", lovedGifts: [], likedGifts: [], birthday: nothing, unlock: nothing });
  const request = {
    neighbor: [{ ref: "neighbor.1013", name: { eng: "Msafiri" } }],
    request: { eng: "1 piece of natural-fiber furniture" },
    details: { eng: "natural-fiber furniture" },
    category: { eng: "Furniture + Natural Fiber" },
  };
  const columns = ["request", "details", "category"].map((key) => ({ key, type: "text", label: { eng: key } }));
  const armchair = (id: string, name: string, more: object = {}) =>
    make("furniture", id, name, { category: "basic", size: nothing, sellPrice: nothing, setTheme: nothing, materials: fiber, ...more });
  const sketch = (id: string, no: number, way: object) =>
    [`furniture.${id}`, { id: `furniture.${id}`, no, leaf: null, sub: null, size: "1 × 1", colors: [], materials: fiber.value, way, source: null, set: null }] as [string, unknown];
  const glenn = make("shop", "glenns-goods", "Glenn's Goods", { slug: "glenns-goods", stock: { table: "shops", prefix: "glenn-" }, currencies: [] });

  beforeEach(() => {
    world.tables = {
      "neighbor-requests": table([{ id: "all", rows: [request] }]),
      shops: table([
        {
          id: "glenn-furniture",
          title: { eng: "Glenn's Goods: Furniture" },
          rows: [
            { item: [{ ref: "furniture.1", name: { eng: "Hedge" } }], price: 40, currency: { eng: "Dough" } },
            { item: [{ ref: "furniture.2", name: { eng: "Held Tower" } }], price: 10, currency: { eng: "Dough" } },
          ],
        },
      ]),
    };
    const price = { type: "price", amount: 40, currency: "Dough", currencyKey: "Dough", dough: true };
    world.sketches = [sketch("1", 1, price), sketch("2", 2, price)];
    world.entities = [msafiri, glenn, armchair("1", "Hedge")];
  });

  it("shows pieces that count under the request, links to them and leaves out an entry held back from the public", async () => {
    world.mentions = [{ key: "neighbor-requests", title: { eng: "Requests" }, section: { id: "all", title: { eng: "Requests" }, columns }, rows: [request] }];
    const quests = (await view(msafiri)).markup("bond-quests");
    expect(quests).toMatch(/<a href="#request-natural-fiber"[^>]*>natural-fiber furniture<\/a>/);
    expect(quests).toMatch(/<h3 id="request-natural-fiber"[^>]*>1 piece of natural-fiber furniture<\/h3>/);
    expect(quests).toContain('href="/furniture/hedge"');
    expect(quests).toContain('href="/furniture?material=natural-fiber"');
    expect(quests).not.toContain("Held Tower");
  });

  it("ends the lead of a piece that counts, and only of that", async () => {
    expect((await view(armchair("5", "Rattan Armchair"))).lead).toMatch(/It counts for Msafiri's request: 1 piece of natural-fiber furniture\.$/);
    expect((await view(armchair("5", "Rattan Armchair"))).leadMarkup).toContain('href="/neighbors/msafiri#request-natural-fiber"');
    expect((await view(armchair("6", "Bench", { materials: { value: ["material:wood"] } }))).lead).not.toContain("It counts for");
    expect((await view(armchair("7", "Reed Floor", { subType: { value: "furniture:flooring" } }))).lead).not.toContain("It counts for");
  });
});

describe("a Miracle Feast page", () => {
  const dish = (id: string, name: string) => make("recipe", id, name, { materials: [], unlock: nothing, outputQty: 1, extra: [row("Ingredients", "Fish")] });
  const feast = dish("2040021", "Miracle Feast Mega Skewer");
  const cooks = (id: string, name: string, chef: number | null) => ({
    dish: [{ ref: `recipe.${id}`, name: { eng: name } }],
    type: { eng: "Grilled Dish" },
    category: { eng: chef === null ? "Secret" : "Simple" },
    ...(chef === null ? {} : { chef }),
  });

  beforeEach(() => {
    world.tables = {
      cooking: table([
        { id: "miracle-feasts", rows: [{ type: { eng: "Grilled Dish" }, feast: [{ ref: "recipe.2040021", name: { eng: "Mega Skewer" } }], price: 200, strength: 180 }] },
        { id: "miracle-feast-chance", rows: [{ level: 4, types: { eng: "Stew, Grilled Dish" } }] },
        { id: "dishes", rows: [cooks("2010003", "Secret Fish", null), cooks("2010002", "Baked Fish", 6), cooks("2010001", "Skewers", 4), cooks("2010004", "Net Fortune Fish", 4)] },
      ]),
    };
    world.entities = [feast, dish("2010001", "Skewers"), dish("2010002", "Baked Fish"), dish("2010003", "Secret Fish")];
  });

  it("says what it is and how it happens, without calling it a recipe or giving raw chances", async () => {
    const page = await view(feast);
    expect(page.lead).toBe("Miracle Feast Mega Skewer is a Miracle Feast: a rare result when you cook any Grilled Dish. You need Chef Level 4 or higher.");
    expect(page.strip).toEqual(["How to get: Cook any Grilled Dish", "Chef Level: 4 or higher", "Sell price: 200 Dough", "Strength: 180"]);
    expect(page.ids).toEqual(["feast", "dishes"]);
    expect(page.body("feast")).not.toMatch(/%/);
  });

  it("lists the dishes that can become it in order and never one held back from the public", async () => {
    const dishes = (await view(feast)).body("dishes");
    expect(dishes).toBe("Skewers Chef Level 4 Baked Fish Chef Level 6 Secret Fish Secret recipe");
    expect(dishes).not.toContain("Net Fortune");
  });

  it("leaves another dish with a feast in its name alone", async () => {
    const other = dish("2010002", "Seafood Feast");
    expect((await view(other)).lead).not.toContain("Miracle Feast");
  });
});

describe("earning Bazaar currencies", () => {
  const pays = (name: string, qty: number) => [{ qty, name: { eng: name } }];
  beforeEach(() => {
    world.tables = {
      "daily-tasks": table([
        { id: "mingle", rows: [{ reward: pays("Bazaar Jelly", 10) }, { reward: pays("Bazaar Jelly", 5) }] },
        {
          id: "bazaar-first-rewards",
          rows: [
            { count: 2, reward: pays("Hat-Trick Magic Ticket", 2) },
            { count: 3, reward: pays("Bazaar Jelly", 5) },
            { count: 4, reward: pays("Hat-Trick Magic Ticket", 3) },
            { count: 5, reward: pays("Bazaar Jelly", 5) },
          ],
        },
      ]),
    };
    world.entities = [
      make("neighbor", "g", "Goodman", { role: "npc" }),
      make("shop", "k", "Galactic Bazaar Prize Kiosk", { currencies: [{ kind: "currency", id: "currency.1" }] }),
    ];
  });
  const jelly = make("currency", "1", "Bazaar Jelly", { extra: [row("Where you get it", "Any activity at the Galactic Bazaar"), row("Where you spend it", "The Prize Kiosk")] });

  it("lists each activity before where to spend it and drops the vague line", async () => {
    const page = await view(jelly);
    expect(page.ids.slice(0, 2)).toEqual(["earn", "spend"]);
    const earn = page.markup("earn");
    expect(plain(earn)).toMatch(/^You can earn 80 Bazaar Jellies a day\./);
    expect(plain(earn)).toContain("One-time Bazaar tasks For finishing 3, then 5 of them. 10 in all");
    expect(plain(earn)).toContain("5 to 10 each");
    expect(earn).toContain('href="/dailies#tasks-mingle"');
    expect(earn).not.toContain("Pitch");
    expect(page.details).toEqual([]);
    expect(page.strip[0]).toBe("Where to earn it: Beat Boogie, Street interviews, and 3 more");
  });

  it("shows a name without a page as plain text and no empty amount", async () => {
    const earn = (await view(jelly)).markup("earn");
    expect(earn).toMatch(/<a href="[^"]*goodman">Street interviews/);
    expect(earn).not.toMatch(/<a [^>]*>Storytime/);
    expect(earn).not.toMatch(/<p[^>]*><\/p>/);
  });

  it("counts the tickets from the one-time tasks", async () => {
    const earn = (await view(make("currency", "2", "Hat-Trick Magic Ticket"))).body("earn");
    expect(earn).toContain("2 tickets for finishing 2 of them, 3 more for 4. 5 in all");
    expect(earn).not.toContain("80 Bazaar");
  });

  it("adds nothing to a currency we know nothing about", async () => {
    const page = await view(make("currency", "3", "Sea Whistle"));
    expect(page.ids).toEqual([]);
    expect(page.strip).toEqual([]);
  });
});

describe("the facts under the title", () => {
  it("keeps a single fact in Details instead of a strip", async () => {
    const cost = make("currency", "7", "Whistle");
    world.entities = [cost];
    const page = await view(make("banner", "1", "Pool", { status: "permanent", currencies: [refOf(cost)], featured: [], tables: [] }));
    expect(page.strip).toEqual([]);
    expect(page.details).toContain("Costs");
  });

  it("says a pool has ended, with its date and no countdown", async () => {
    const cost = make("currency", "7", "Whistle");
    world.entities = [cost];
    const pool = { status: "past", currencies: [refOf(cost)], featured: [], tables: [], schedule: { start: "2026-12-04", end: "2026-12-20T05:59:59", timeBasis: "server", utcOffset: null } };
    const page = await view(make("banner", "1", "Pool", pool));
    expect(page.strip).toEqual(["Ended: Dec 20, 2026, 05:59 server time", "Costs: Whistle"]);
    expect(page.details).not.toContain("Costs");
  });

  it("gives an item's shop with its shop price and keeps a second source in Details", async () => {
    world.entities = [make("shop", "g", "Glenn's Goods", { currencies: [] })];
    const seeds = (source: string) =>
      make("item", "1", "Petunia Seeds", {
        category: "farming",
        sellPrice: { value: 1 },
        contents: [],
        related: [],
        extra: [row("How to get", "Glenn's Goods: 2 Dough"), row("Shop price", "2 Dough"), row("Obtained from", source)],
      });
    const page = await view(seeds("Neighbor Event Reward"));
    expect(page.strip).toEqual(["How to get: Glenn's Goods", "Shop price: 2 Dough"]);
    expect(page.details).toContain("Sell price");
    expect(page.details).toContain("Obtained from");
  });

  it("says how to get an item that has no price, and shows no strip when nobody knows", async () => {
    const shovel = (extra: object[]) => make("item", "2", "Shovel", { category: "tool", sellPrice: nothing, contents: [], related: [], extra });
    const page = await view(shovel([row("Obtained from", "At the beginning of the game")]));
    expect(page.strip).toEqual(["How to get: At the beginning of the game"]);
    expect(page.details).not.toContain("Obtained from");
    expect((await view(shovel([]))).strip).toEqual([]);
  });

  it("finds the shop of an item that the shop table only names", async () => {
    const box = make("item", "4", "Taffeh Inspo Gift Box I", { category: "gift-box", sellPrice: nothing, contents: [], related: [], extra: [row("Shop price", "50 Dough")] });
    world.entities = [box, make("shop", "glenns-goods", "Glenn's Goods", { stock: { table: "shops", prefix: "glenn-" }, currencies: [] })];
    world.tables = {
      shops: table([
        { id: "glenn-inspo-boxes", title: { eng: "Glenn's Goods: Inspo gift boxes" }, rows: [{ item: [{ name: { eng: "Taffeh Inspo Gift Box I" } }], price: 50, currency: { eng: "Dough" } }] },
      ]),
    };
    const page = await view(box);
    expect(page.strip).toEqual(["How to get: Glenn's Goods", "Shop price: 50 Dough"]);
    expect(page.details).not.toContain("Shop price");
  });

  it("shows the paid price of an item whose first ones are free", async () => {
    const anchor = [{ ref: "item.3", name: { eng: "Star Anchor" } }];
    const shelf = { id: "loomix-star-anchor", title: { eng: "Loomix Mart: Star Anchor" }, columns: [] };
    const footprint = { eng: "Footprint" };
    world.mentions = [
      {
        key: "shops",
        title: { eng: "Shops" },
        section: shelf,
        rows: [
          { item: anchor, price: 0, currency: footprint, restocks: { eng: "First 2 free" } },
          { item: anchor, price: 300, currency: footprint, restocks: { eng: "3 a day once unlocked" } },
        ],
      },
    ];
    const page = await view(make("item", "3", "Star Anchor", { category: "other", sellPrice: nothing, contents: [], related: [] }));
    expect(page.strip).toEqual(["How to get: Loomix Mart", "Shop price: 300 Footprints (first 2 free) 3 a day once unlocked"]);
  });

  it("gives the source, the price and the number of pieces of a furniture set", async () => {
    const pieces = [1, 2].map((n) => make("furniture", String(n), `Piece ${n}`, { size: nothing, recipe: { kind: "recipe", id: `recipe.${n}` } }));
    world.entities = [...pieces, make("neighbor", "r", "Rebella", { role: "neighbor" })];
    const set = make("furniture-set", "1", "Amberfall", { pieces: pieces.map(refOf), sources: { value: [{ type: "neighbor", label: { eng: "Rebella's Special Activity" } }] } });
    const page = await view(set);
    expect(page.strip).toEqual(["How to get: Rebella's Special Activity", "Full price: All crafted", "Pieces: 2"]);
    expect(page.stripMarkup).toContain('href="/neighbors/rebella"');
  });
});

describe("the tags under an islet's name", () => {
  it("lets a long islet type break onto a second line on a narrow phone", async () => {
    const islet = make("islet", "waterwheel", "Waterwheel Islet", { type: "mixed-fish", visibility: "public", notes: {}, unlock: nothing, creatures: [], specialties: [] });
    const tag = elements(await EntityView({ entity: islet as unknown as Entity })).find(
      (node) => kindOf(node) === "Tag" && node.props.children === eng.isletType["mixed-fish"],
    );
    expect(tag).toBeDefined();
    expect(html(tag)).not.toContain("whitespace-nowrap");
  });
});

describe("where a piece comes from, at the top", () => {
  const piece = (extra: object[] = []) =>
    make("furniture", "2132", "Live Display", { category: "functional", size: nothing, sellPrice: nothing, setTheme: nothing, extra });
  const harpeno = make("neighbor", "1017", "Harpeno", { lovedGifts: [], likedGifts: [] });
  const archiboo = make("currency", "200025", "White Archiboo");
  const mentionOf = (key: string, id: string, rows: object[], title = "Season of Snowfall") => ({
    key,
    title: { eng: title },
    section: { id, title: { eng: "Neighbor Keepsakes" }, columns: [{ key: "cost", label: { eng: "Archiboos" }, type: "number" }] },
    rows,
  });
  const reward = [{ ref: "furniture.2132", name: { eng: "Live Display" } }];
  const giver = [{ ref: "neighbor.1017", name: { eng: "Harpeno" } }];
  const keepsake = mentionOf("neighbor-keepsakes", "keepsakes", [{ neighbor: giver, stage: 2, cost: 32, repeat: 16, reward }]);

  beforeEach(() => {
    world.entities = [harpeno, archiboo];
    world.tables = {
      "neighbor-keepsakes": table([{ id: "archiboos", rows: [{ neighbor: giver, archiboo: [{ ref: "currency.200025", name: { eng: "White Archiboo" } }] }] }]),
    };
  });

  it("names the neighbor, stage and cost of a Keepsake, links them, and drops the table below", async () => {
    world.mentions = [keepsake];
    const page = await view(piece([row("Obtained from", "Neighbor Keepsakes")]));
    expect(page.lead).toBe(
      "Live Display is a functional piece for your home. It's Harpeno's Growth Stage 2 Keepsake, for 32 White Archiboos. An extra copy costs 16.",
    );
    expect(page.strip[0]).toBe("How to get: Harpeno's Keepsake, Growth Stage 2");
    expect(page.stripMarkup).toContain('href="/neighbors/harpeno#data-neighbor-keepsakes"');
    expect(page.ids).not.toContain("extras");
  });

  it("says when a season Keepsake needs the pass, with the price of an extra copy only", async () => {
    world.mentions = [
      mentionOf("season-of-snowfall", "neighbor-keepsakes", [{ neighbor: giver, stage: 4, track: { eng: "Travel Pass" }, repeat: 5, reward }]),
    ];
    expect((await view(piece())).lead).toContain(
      "It's Harpeno's Growth Stage 4 Keepsake in the Season of Snowfall. It's on the Travel Pass track, so you need the pass. An extra copy costs 5 White Archiboos.",
    );
  });

  it("never writes a neighbor who has no public page into the source line", async () => {
    world.entities = [archiboo];
    world.mentions = [keepsake];
    const page = await view(piece([row("Obtained from", "Neighbor Keepsakes")]));
    expect(page.lead).toBe("Live Display is a functional piece for your home. How to get: Neighbor Keepsakes.");
    expect(page.strip.join(" ")).not.toContain("Harpeno");
  });

  it("prices a Giftarium piece and says how its stand works", async () => {
    const giftarium = (stand: string) => [
      mentionOf("neighbor-services", "giftarium", [{ item: reward, price: [{ name: { eng: "Omni-Voucher" }, qty: 25 }], stand: { eng: stand } }]),
    ];
    world.mentions = giftarium("Rotates daily");
    const page = await view(piece());
    expect(page.lead).toContain("It costs 25 Omni-Vouchers at the Giftarium in the Omni-Gallery, on a stand that changes daily.");
    expect(page.strip[0]).toBe("How to get: 25 Omni-Vouchers at the Giftarium");
    world.mentions = giftarium("Always on display");
    expect((await view(piece())).lead).toContain("where it's always on display.");
  });

  it("says how many sales a Trading Rack takes", async () => {
    const racks = (sales: number) => [mentionOf("neighbor-services", "trading-racks", [{ rack: reward, sales }])];
    world.mentions = racks(10);
    expect((await view(piece())).lead).toContain("Sell 10 items through a Trading Rack, then claim this one from Fella at the Galactic Bazaar.");
    const labeled = { ...piece([row("Obtained from", "Memo Task Reward")]), sources: { value: [{ type: "reward", label: { eng: "Memo Task Reward" } }] } };
    const large = await view(labeled);
    expect(large.strip[0]).toBe("How to get: Sell 10 items, then see Fella");
    expect(large.lead + large.details).not.toContain("Memo Task Reward");
    world.mentions = racks(0);
    expect((await view(piece())).lead).toContain("Fella gives you this first rack at the Galactic Bazaar. You don't have to sell anything first.");
  });

  it("shows both ways to get a piece that has two", async () => {
    const label = (eng: string) => ({ type: "reward", label: { eng } });
    const tile = {
      ...piece([row("Obtained from", "Reach the daily limit in Beat Boogie")]),
      sources: { value: [label("Civilla's Prize Wheel"), label("Reach the daily limit in Beat Boogie")] },
    };
    const page = await view(tile);
    expect(page.strip[0]).toBe("How to get: Civilla's Prize Wheel Reach the daily limit in Beat Boogie");
    expect(page.lead).toContain("How to get: Civilla's Prize Wheel; Reach the daily limit in Beat Boogie.");
  });

  it("puts a written source in place of the label and keeps it out of the details", async () => {
    const page = await view(piece([row("Obtained from", "Memo Task Reward"), row("Source details", "Mobai gives you one.")]));
    expect(page.lead).toBe("Live Display is a functional piece for your home. Mobai gives you one.");
    expect(page.strip[0]).toBe("How to get: Memo Task Reward");
    expect(page.details).not.toContain("Source details");
  });
});

describe("where a gathered thing comes from, at the top", () => {
  const found = (name: string, extra: object[] = [], more: object = {}) =>
    make("forage", name.toLowerCase().replace(/ /g, "-"), name, { locations: [], seasons: [], sellPrice: nothing, extra, ...more });
  const bazaar = (id: string, price: number, currency: string, section: string, title: string) => ({
    key: "shops",
    title: { eng: "Shops" },
    section: { id: section, title: { eng: title }, columns: [] },
    rows: [{ item: [{ ref: id, name: { eng: "x" } }], price, currency: { eng: currency } }],
  });

  it("finds the tree that bears a fruit even when the fruit does not name it", async () => {
    const shoot = found("Bamboo Shoot");
    const starsea = make("planetoid", "starsea", "Starsea Islets", { biome: "unknown", unlock: nothing });
    const bamboo = found("Bamboo", [row("Bears", "Bamboo Shoot")], { locations: [refOf(starsea)] });
    world.entities = [shoot, bamboo, starsea];
    world.tables = {
      drops: table([
        { id: "tree-shaking", rows: [{ tree: [{ ref: bamboo.id, name: { eng: "Bamboo" } }], item: [{ name: { eng: "Bamboo Shoot" } }], chance: { eng: "99.9%" } }] },
      ]),
    };
    expect((await view(shoot)).lead).toBe(
      "Bamboo Shoots drop from Bamboo. Shaking gives you one 99.9% of the time. Bamboo grows on Starsea Islets.",
    );
  });

  it("speaks of fruits and trees in the plural and of a crop in the singular", async () => {
    const hexia = make("planetoid", "hexia", "Hexia", { biome: "forest", unlock: nothing });
    const plum = found("Plum");
    const tree = found("Plum Tree", [row("Bears", "Plum")], { locations: [refOf(hexia)] });
    world.entities = [plum, tree, hexia];
    const page = await view(plum);
    expect(page.lead).toBe("Plums drop from Plum Trees. Plum Trees grow on Hexia.");
    expect(page.strip[0]).toBe("Where: Plum Tree");
  });

  it("calls Neighbor clothing clothing and points to the version you can wear", async () => {
    const pair = found("Sunny Sneakers", [row("Obtained from", "Neighbor Wardrobe")]);
    const own = make("clothing", "1", "Sunny Sneakers", {
      sources: { value: [{ type: "shop", label: { eng: "Loomix Mart" }, price: 900, currency: { eng: "Footprint" } }] },
    });
    world.entities = [pair, own];
    world.mentions = [bazaar(pair.id, 300, "Neighbor Outfit Token", "wardrobe", "Neighbor Wardrobe")];
    const page = await view(pair);
    expect(page.lead).toBe(
      "Sunny Sneakers are clothing for your Neighbors, not something you gather. To wear it yourself, buy the player version at Loomix Mart for 900 Footprints. For your Neighbors, it's sold at the Neighbor Wardrobe for 300 Neighbor Outfit Tokens.",
    );
    expect(page.leadMarkup).toContain('href="/clothing/sunny-sneakers"');
    expect(page.strip[0]).toBe("How to get: 300 Neighbor Outfit Tokens at Neighbor Wardrobe");
    expect(page.strip.join()).not.toContain("Season");
  });

  it("leads with the price when nothing says where it comes from and the season rules nothing out", async () => {
    const flake = found("Snowflake", [], { sellPrice: { value: 50 } });
    world.entities = [flake];
    expect((await view(flake)).strip.map((fact) => fact.split(":")[0])).toEqual(["Sell price", "Season"]);
    const spring = await view({ ...flake, seasons: ["spring"] });
    expect(spring.strip.map((fact) => fact.split(":")[0])).toEqual(["Season", "Sell price"]);
  });

  it("opens an ingredient page with the shop that sells it", async () => {
    const egg = found("Egg", [row("How to get", "Glenn's Goods: 10 Dough")], { cooksInto: [{ kind: "recipe", id: "recipe.1" }] });
    world.entities = [egg];
    world.mentions = [bazaar(egg.id, 10, "Dough", "glenn-supplies", "Glenn's Goods: Ingredients and supplies")];
    const page = await view(egg);
    expect(page.lead).toBe("Egg is a cooking ingredient. Sold at Glenn's Goods for 10 Dough.");
    expect(page.strip[0]).toBe("How to get: 10 Dough at Glenn's Goods");
  });

  it("leaves out a dish that has no public page", async () => {
    const egg = found("Egg", [], { cooksInto: ["1", "2"].map((id) => ({ kind: "recipe", id: `recipe.${id}` })) });
    world.entities = [egg, make("recipe", "1", "Omelet", { materials: [], unlock: nothing, outputQty: 1 })];
    const page = await view(egg);
    expect(page.body("cooks-into")).toBe("Omelet");
  });

  it("says how to pick a mushroom and what a chest seed grows into", async () => {
    const mushroom = found("Shiitake", [row("Type", "Mushroom"), row("Obtained from", "Gathering")]);
    const seed = found("Pine Seed", [
      row("Type", "Seed"),
      row("Grows into", "Pine"),
      row("Obtained from", "Season of Snowfall Starsea Voyage Surprise Chest (Chance)"),
    ]);
    world.entities = [mushroom, seed];
    const picked = await view(mushroom);
    expect(picked.strip[0]).toBe("How to get: You pick it up from the ground.");
    expect(picked.lead).toBe("Shiitake is a mushroom you can cook with.");
    const sown = await view(seed);
    expect(sown.strip[0]).toBe("How to get: It's a chance drop from Surprise Chests on Season of Snowfall voyages.");
    expect(sown.lead).toBe("Plant Pine Seed to grow Pine.");
  });

  it("opens a crop grade with how to grow that grade and when it unlocks", async () => {
    world.tables = {
      farming: table([
        {
          id: "grades",
          rows: [
            { grade: { eng: "Plump" }, level: 1, how: { eng: "Put the same crop next to it." } },
            { grade: { eng: "Stunted" }, level: 1, how: { eng: "Comes from poor care." } },
          ],
        },
      ]),
    };
    const rows = (grade: string) => [row("Crop", "Carrot"), row("Grade", grade), row("How to grow", "Short form")];
    const plump = found("Plump Carrot", rows("Plump"), { cookingGrade: 2 });
    const page = await view(plump);
    expect(page.lead).toBe(
      "Plump Carrot is the Plump grade of Carrot. Put the same crop next to it. It can only grow once you reach Farming Skill Lv. 2.",
    );
    expect(page.details).not.toContain("How to grow");
    const stunted = { ...found("Stunted Carrot", rows("Stunted")), kind: "crop", growthDays: nothing, regrows: nothing, seedPrice: nothing };
    expect((await view(stunted)).lead).toBe("Stunted Carrot is the Stunted grade of Carrot. Comes from poor care.");
  });

  it("treats a crop stored as a gathered item like any other crop", async () => {
    const seeds = make("item", "1", "Eggplant Seeds", { category: "seed" });
    const facts = [
      row("Crop", "Eggplant"),
      row("Grade", "Regular"),
      row("Grown from", "Eggplant Seeds"),
      row("Seed price", "2 Dough"),
      row("Growth", "Eggplant Seeds → Eggplant Seedling → Eggplant Plant"),
      row("Regrows after harvest", "Yes"),
    ];
    const offer = { item: [{ name: { eng: "Eggplant Seeds" } }], price: 2, currency: { eng: "Dough" }, level: 1, limit: 20 };
    world.tables = {
      shops: table([
        { id: "glenn-crop-seeds-daily", title: { eng: "Glenn's Goods: Crop seeds (daily picks)" }, rows: [offer] },
        { id: "glenn-crop-seeds", title: { eng: "Glenn's Goods: Crop seeds" }, rows: [offer] },
      ]),
    };
    world.entities = [seeds];
    const page = await view(found("Eggplant", facts));
    expect(page.type).toBe("Crop");
    expect(page.body("grow")).toBe("Growth Eggplant Seeds → Eggplant Seedling → Eggplant Plant Regrows after harvest Yes");
    expect(page.details).not.toEqual(expect.arrayContaining(["Growth"]));
    expect(page.details).not.toEqual(expect.arrayContaining(["Crop"]));
    expect(page.strip[0].match(/Glenn's Goods/g)).toHaveLength(1);

    const tree = await view(found("Apple Tree", [row("Type", "Tree"), row("Grown from", "Apple Tree Seed"), row("Growth", "Seed → Apple Tree")]));
    expect(tree.type).toBe("Forage");
    expect(tree.ids).not.toContain("grow");
  });

  it("says when the chances of a yield step leave something open, and only then", async () => {
    const crop = { ...found("Tomato", [row("Crop", "Tomato")]), kind: "crop", growthDays: nothing, regrows: nothing, seedPrice: nothing };
    const columns = [["points", "Points"], ["one", "1 produce (%)"], ["two", "2 produce (%)"], ["three", "3 produce (%)"]].map(([key, label]) => ({ key, type: "number", label: { eng: label } }));
    const steps = (three: number) => [
      { key: "farming", title: { eng: "Growing" }, section: { id: "yield", title: { eng: "Yield steps" }, columns }, rows: [{ points: 0, one: 100, two: 0, three: 0 }, { points: 160, one: 65, two: 20, three }] },
    ];
    world.mentions = steps(5);
    expect((await view(crop)).all).toContain("The chances listed for the best step add up to 90%. We don't know what the other 10% gives.");
    world.mentions = steps(15);
    expect((await view(crop)).all).not.toContain("add up to");
  });

  it("says how long a crop takes and how often it can be harvested, once that is known", async () => {
    const crops = (facts: object) => ({ "crop-grades": table([{ id: "crops", rows: [{ crop: { eng: "Wheat" }, stages: 1 }, { crop: { eng: "Carrot" }, stages: 2, ...facts }] }]) });
    const facts = [row("Crop", "Carrot"), row("Grade", "Regular")];
    const planted = { ...found("Carrot", facts), kind: "crop", growthDays: nothing, regrows: { value: true }, seedPrice: nothing };
    const picked = found("Carrot", facts);

    world.tables = crops({});
    for (const crop of [planted, picked]) {
      const { strip, details } = await view(crop);
      expect(strip.join()).not.toMatch(/Growth time|Harvests/);
      expect(details).not.toContain("Growth time");
      expect(details).not.toContain("Harvests");
    }

    world.tables = crops({ days_to_harvest: 3, harvests: 4 });
    for (const crop of [planted, picked]) {
      expect((await view(crop)).strip).toEqual(expect.arrayContaining(["Growth time: 3 days", "Harvests: 4"]));
    }
    expect((await view(planted)).body("grow")).toContain("Growth time 3 days Harvests 4 Regrows Yes");
    expect((await view({ ...planted, growthDays: { value: 1 } })).strip).toContain("Growth time: 1 day");
  });
});

const placed = (id: string, name: string, more: object = {}) =>
  make("furniture", id, name, {
    category: "decor",
    subCategory: "Decor",
    size: { value: { w: 1, h: 1 } },
    sellPrice: nothing,
    setTheme: nothing,
    catalogNo: Number(id),
    ...more,
  });
const soldFor = (label: string, price: number, currency = "Dough") => ({
  sources: { value: [{ type: "shop", label: { eng: label }, price, currency: { eng: currency } }] },
});

describe("a family of near-identical pieces", () => {
  const box = (n: number, more: object = {}) => placed(String(n), `Party Box #${n}`, { ...soldFor("Glenn's Goods", 290), ...more });

  it("compares every member on the page that leads the family", async () => {
    const wide = { size: { value: { w: 2, h: 1 } }, ...soldFor("Loomix Mart", 300, "Footprint") };
    world.entities = [box(1), box(2), box(3, wide)];
    const page = await view(world.entities[0]);
    expect(page.ids[0]).toBe("compare");
    expect(page.body("compare")).toBe(
      "They differ in size, price, and how you get them. Party Box #1 Glenn's Goods · 1 × 1 tiles This one 290 Dough Party Box #2 Glenn's Goods · 1 × 1 tiles 290 Dough Party Box #3 Loomix Mart · 2 × 1 tiles 300 Footprints",
    );
    expect(page.markup("compare")).toContain('href="/furniture/party-box-2"');
    expect(page.markup("compare").match(/@max-md:flex-col/g)).toHaveLength(3);
    expect(page.markup("compare")).not.toContain('href="/furniture/party-box-1"');
  });

  it("only links to the comparison from the other members", async () => {
    world.entities = [box(1), box(2), box(3)];
    const page = await view(world.entities[1]);
    expect(page.ids).not.toContain("compare");
    expect(page.all).toContain("It's one of 3 in the Party Box family. Compare all 3");
    expect(page.allMarkup).toContain('href="/furniture/party-box-1#compare"');
  });

  it("says so when only the look differs", async () => {
    world.entities = [box(1), box(2)];
    expect((await view(world.entities[0])).body("compare")).toBe(
      "Only the look differs. The same for all: Glenn's Goods · 1 × 1 tiles · 290 Dough Party Box #1 This one Party Box #2",
    );
  });

  it("shows what a crafted member takes, and no material that has no page", async () => {
    const wood = make("forage", "1", "Wood");
    const card = (n: number) =>
      make("recipe", String(n), `Card ${n}`, {
        outputQty: 1,
        unlock: nothing,
        materials: [{ item: refOf(wood), qty: n * 2 }, { item: { kind: "forage", id: "forage.hidden" }, qty: 7 }],
      });
    const crafted = [1, 2].map((n) => placed(String(n), `Party Box #${n}`, { recipe: { kind: "recipe", id: `recipe.${n}` } }));
    world.entities = [...crafted, wood, card(1), card(2)];
    const body = (await view(crafted[0])).body("compare");
    expect(body).toContain("The same for all: 1 × 1 tiles · Craft Party Box #1 Wood ×2 This one Party Box #2 Wood ×4");
    expect(body).not.toContain("×7");
  });

  it("leaves out a member and a giver that are not public", async () => {
    const gift = { sources: { value: [{ type: "neighbor", label: { eng: "Gift from Nerina" } }] } };
    const hidden = box(3, gift);
    world.entities = [box(1, gift), box(2, gift)];
    const page = await view(world.entities[0]);
    expect(page.body("compare")).not.toContain("Nerina");
    expect(page.body("compare")).not.toContain(hidden.name.eng);
    expect(page.body("compare")).toContain("The same for all: 1 × 1 tiles Party Box #1 This one Party Box #2");
  });

  it("lists a piece in one section only, below the comparison or without it", async () => {
    const wheel = { sources: { value: [{ type: "event", label: { eng: "Civilla's Prize Wheel" } }] } };
    const tiles = [1, 2, 3, 4].map((n) => box(n, wheel));
    const others = [7, 8].map((n) => placed(String(n), `Prize ${"AB"[n - 7]}`, wheel));
    world.entities = [...tiles, ...others];
    const way = { type: "source", label: "Civilla's Prize Wheel", labelKey: "Civilla's Prize Wheel" };
    world.sketches = world.entities.map(({ id }, at) => [
      id,
      { id, no: at, leaf: at < 4 ? "furniture:tile" : null, sub: null, size: "1 × 1", colors: [], materials: [], way, source: "Civilla's Prize Wheel", details: null, set: null },
    ]) as never;
    const first = await view(tiles[0]);
    expect(first.ids).toContain("compare");
    expect(first.ids).not.toContain("more-like-this");
    expect(first.body("same-source")).not.toContain("Party Box");
    expect(first.body("same-source")).toContain("Prize B");
    const second = await view(tiles[1]);
    expect(second.body("more-like-this")).toContain("Party Box #3");
    expect(second.body("same-source")).not.toContain("Party Box");
  });
});

describe("a furniture set page", () => {
  const wood = make("forage", "1", "Wood");
  const card = make("recipe", "9", "Inspo Card: Nook Bed", { outputQty: 1, unlock: nothing, materials: [{ item: refOf(wood), qty: 10 }] });
  const pieces = [
    placed("1", "Nook Wallpaper", { subCategory: "Wall", setTheme: { value: "Nook" }, ...soldFor("Glenn's Goods", 630) }),
    placed("2", "Nook Flooring", { subCategory: "Flooring", setTheme: { value: "Nook" }, ...soldFor("Loomix Mart", 600, "Footprint") }),
    placed("3", "Nook Bed", { recipe: refOf(card), sources: { value: [{ type: "neighbor", label: { eng: "Gift from Medowlyn" } }] } }),
  ];
  const set = make("furniture-set", "1", "Nook", { pieces: [...pieces.map(refOf), { kind: "furniture", id: "furniture.hidden" }] });

  it("lists each piece with its price or materials, its source and the total", async () => {
    world.entities = [...pieces, wood, card, make("neighbor", "12", "Medowlyn")];
    const page = await view(set);
    expect(page.body("pieces")).toBe(
      [
        "3 pieces: 630 Dough and 600 Footprints for the 2 sold in shops, 1 crafted",
        "Nook Wallpaper Glenn's Goods · 1 × 1 tiles 630 Dough",
        "Nook Flooring Loomix Mart · 1 × 1 tiles 600 Footprints",
        "Nook Bed Gift from Medowlyn · 1 × 1 tiles Wood ×10 Craft",
        "Materials for the crafted piece: Wood ×10.",
        "For the room itself, use Nook Wallpaper with Nook Flooring.",
      ].join(" "),
    );
    expect(page.markup("pieces").match(/<li/g)).toHaveLength(3);
  });

  it("does not name a giver who is not public", async () => {
    world.entities = [...pieces, wood, card];
    expect((await view(set)).body("pieces")).not.toContain("Medowlyn");
  });
});

describe("a piece that belongs to a room", () => {
  const scene = { card: "https://cdn.miracleparade.com/icons/nook-640.webp", full: "https://cdn.miracleparade.com/icons/nook.webp" };
  const wall = placed("1", "Nook Wallpaper", { subCategory: "Wall", ...soldFor("Glenn's Goods", 630) });
  const floor = placed("2", "Nook Flooring", { subCategory: "Flooring", ...soldFor("Glenn's Goods", 630) });
  const inSet = (picture: object) => {
    const set = make("furniture-set", "1", "Nook", { pieces: [refOf(wall), refOf(floor)], scene: picture });
    world.entities = [wall, floor, set];
    world.backlinks = [{ relation: "partOf", entities: [set] }];
    world.mentions = [
      {
        key: "furniture-sets",
        title: { eng: "Sets" },
        section: { id: "sets", title: { eng: "Sets" }, columns: [] },
        rows: [{ set: { eng: "Nook" }, pieces: [wall, floor].map((each) => ({ ref: each.id, name: each.name })) }],
      },
    ];
  };

  it("shows the set's scene late and at a fixed size, with a link to the set", async () => {
    inSet(scene);
    const markup = (await view(wall)).markup("set");
    const picture = markup.match(/<img[^>]*nook[^>]*>/)![0];
    expect(picture).toContain('loading="lazy"');
    expect(picture).toMatch(/width="1024" height="512"/);
    expect(picture).toContain(`${scene.card} 640w`);
    expect(markup).toMatch(/<figcaption[^>]*>The <a href="\/furniture-sets\/nook">Nook<\/a> set together\.<\/figcaption>/);
  });

  it("shows no picture from another host", async () => {
    inSet({ ...scene, full: "https://example.com/nook.webp" });
    expect((await view(wall)).markup("set")).not.toContain("<figure");
  });

  it("links a wall and its floor to each other", async () => {
    world.entities = [wall, floor];
    const onWall = await view(wall);
    expect(onWall.lead).toContain("Its matching floor is Nook Flooring.");
    expect(onWall.leadMarkup).toContain('href="/furniture/nook-flooring"');
    expect((await view(floor)).lead).toContain("Its matching wall is Nook Wallpaper.");
    world.entities = [wall];
    expect((await view(wall)).lead).not.toContain("matching");
  });
});

describe("a story character's page", () => {
  it("lists the stories you meet them in and drops one of a hidden Neighbor", async () => {
    const met = (page: string, text: string) => ({ ...row("Where you meet them", text), href: `https://miracleparade.com/neighbors/${page}` });
    const kate = make("neighbor", "1", "Kate", {
      role: "npc",
      birthday: nothing,
      unlock: nothing,
      lovedGifts: [],
      likedGifts: [],
      extra: [met("harpeno#data-quests", 'Bond Lv. 8, in the Memo "A Race Against Time".'), met("frostia#data-quests", "Bond Lv. 2.")],
    });
    world.entities = [kate, make("neighbor", "2", "Harpeno", { lovedGifts: [], likedGifts: [] })];
    const page = await view(kate);
    expect(page.body("stories")).toBe("Harpeno's story: Bond Lv. 8, in the Memo &quot;A Race Against Time&quot;.");
    expect(page.markup("stories")).toContain('href="/neighbors/harpeno#data-quests"');
    expect(page.details).not.toContain("Where you meet them");
    expect(page.all).not.toMatch(/frostia|Bond Lv\. 2/i);
  });
});

describe("currencies and pools", () => {
  const yarn = make("currency", "17", "Yarn");
  const whistle = make("currency", "29", "Sea Whistle");
  const dress = make("clothing", "1", "Waltz Dress", { category: "dress", sellPrice: nothing });
  const sold = (ref: string, name: string, price: number) => ({ item: [{ ref, name: { eng: name } }], price, limit: 1, currency: [{ name: { eng: "Yarn" } }] });
  const pool = make("banner", "4", "Waltz", {
    currencies: [refOf(whistle)],
    tables: ["pool-4", "exchange-4"].map((section) => ({ table: "starsea-call-pools", section })),
    featured: [],
    status: "current",
  });

  beforeEach(() => {
    world.entities = [yarn, whistle, dress, pool];
    world.tables = {
      "starsea-call-pools": table([
        { id: "pool-4", rows: [[100, 2], [24, 2.6], [22, 2.6], [20, 2.6], [8, 90]].map(([qty, chance]) => ({ item: [{ qty, name: { eng: "Yarn" } }], qty, chance })) },
        { id: "exchange-4", rows: [sold("clothing.1", "Waltz Dress", 200), sold("clothing.hidden", "Secret Hat", 45)] },
      ]),
      currencies: table([{ id: "exchange", rows: [{ from: [{ name: { eng: "Sea Whistle" } }], to: [{ name: { eng: "Lucasprout" } }], rate: 60 }] }]),
    };
  });

  it("says on the currency page how it is earned and what it buys", async () => {
    const page = await view(yarn);
    expect(page.body("earn")).toBe("Calls on Waltz pay 8 to 100 Yarn each. They pay Yarn, not pieces, so there are no duplicates.");
    expect(page.body("spend")).toContain("A piece costs 200 Yarn, and you can buy each one once. One of each of the 1 piece costs 200 Yarn. It doesn't expire.");
    expect(page.all).not.toContain("Secret Hat");
    const used = await view({ ...yarn, usedFor: { value: [{ label: { eng: "Curio Emporium" } }] } });
    expect(used.markup("spend")).toMatch(/<h3[^>]*>In the game<\/h3><p[^>]*>Curio Emporium<\/p>/);
  });

  it("adds the written price of an extra copy to where it is spent", async () => {
    const page = await view({ ...yarn, extra: [row("Extra copies", "Another copy costs half.")] });
    expect(page.body("spend")).toContain("Another copy costs half.");
    expect(page.details).not.toContain("Extra copies");
  });

  it("says on the pool page what a call costs and lists each chance and each price once", async () => {
    const page = await view(pool);
    expect(page.ids.filter((id) => /^(what|pool|exchange)-/.test(id))).toEqual(["what-it-takes", "exchange-4"]);
    expect(page.markup("exchange-4")).toContain("Every pool and exchange counter");
    expect(page.body("what-it-takes")).toBe(
      [
        "Each call costs 1 Sea Whistle (60 Lucasprouts) and pays 8 to 100 Yarn, with 20 or more at least once every 10 calls.",
        "Calls pay Yarn only, and you buy the pieces with it, so no piece has a chance of its own.",
        "Chance per call 100 Yarn 2% 24, 22, or 20 Yarn 2.67% each, 8% in all 8 Yarn 90%",
        "The only piece costs 200 Yarn.",
      ].join(" "),
    );
  });
});
