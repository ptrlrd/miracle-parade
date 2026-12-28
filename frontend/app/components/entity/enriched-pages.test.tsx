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
}));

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
  const groups = (box?.props.groups ?? []) as unknown as { rows: { label: string }[] }[];
  const sections = all.filter((node) => node.type === "section");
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
    expect((await view(make("item", "2", "Shovel", { category: "tool", sellPrice: nothing, contents: [], related: [], extra: [row("Obtained from", "Memo Task Reward")] }))).strip).toEqual([]);
  });

  it("gives the source, the price and the number of pieces of a furniture set", async () => {
    const pieces = [1, 2].map((n) => make("furniture", String(n), `Piece ${n}`, { recipe: { kind: "recipe", id: `recipe.${n}` } }));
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
