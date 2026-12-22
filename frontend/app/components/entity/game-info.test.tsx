import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, className }: { href: string; children: unknown; className?: string }) => (
    <a href={href} className={className}>
      {children as never}
    </a>
  ),
}));

import { currencyFacts, gameInfo } from "./game-info";
import type { Clothing, Currency, Furniture } from "@/types/game-data";

const labels = {
  color: "Color",
  material: "Material",
  style: "Style",
  sources: "Sources",
  footprint: "Footprint",
  footprintValue: "{w} × {h} cells",
  sourcePrice: "{source}: {price} {currency}",
};

const dictionary = new Map([
  ["color:white", { id: "color:white", family: "color", name: { eng: "White" } }],
  ["material:natural-fiber", { id: "material:natural-fiber", family: "material", name: { eng: "Natural Fiber" } }],
  ["clothing:top", { id: "clothing:top", family: "clothing", name: { eng: "Top" } }],
  ["clothing:outerwear", { id: "clothing:outerwear", family: "clothing", name: { eng: "Outerwear" } }],
  ["furniture:seating", { id: "furniture:seating", family: "furniture", name: { eng: "Seating" } }],
  ["furniture:single-seat", { id: "furniture:single-seat", family: "furniture", name: { eng: "Single-Seat" } }],
  ["style:cool", { id: "style:cool", family: "style", name: { eng: "Cool" } }],
]);

const base = { catalogNo: 1, description: { eng: "A practical stool." }, visibility: "public", id: "x", slug: "x" };
const source = { type: "shop", label: { eng: "Glenn's Goods" }, price: 220, currency: { eng: "Dough" } };

function visibleText(piece: Clothing | Furniture): string {
  const info = gameInfo(piece, dictionary, "eng", labels, (value) => String(value));
  const rows = info.rows.map((row) => `${row.label} ${renderToStaticMarkup(<>{row.value}</>)}`).join(" ");
  const lead = renderToStaticMarkup(<>{info.lead}</>);
  return `${rows} ${lead}`.replace(/<[^>]*>/g, " ").replace(/&#x27;/g, "'");
}

describe("game info on a page", () => {
  const furniture = {
    ...base,
    kind: "furniture",
    name: { eng: "Stool" },
    category: "basic",
    setTheme: { value: null },
    size: { value: { w: 1, h: 1 } },
    sellPrice: { value: 4 },
    slot: { value: "furniture:seating" },
    subType: { value: "furniture:seating" },
    leafType: { value: "furniture:single-seat" },
    colors: { value: ["color:white"] },
    materials: { value: ["material:natural-fiber"] },
    sizeTag: { value: "1.5x1" },
    footprint: { value: { w: 1.5, h: 1 } },
    flavor: { value: { eng: "Soft seat." } },
    sources: { value: [source] },
  } as unknown as Furniture;
  const clothing = {
    ...base,
    kind: "clothing",
    name: { eng: "Top" },
    category: "top",
    sellPrice: { value: 1 },
    slot: { value: "clothing:top" },
    subType: { value: "clothing:outerwear" },
    colors: { value: ["color:white"] },
    materials: { value: ["material:natural-fiber"] },
    styles: { value: ["style:cool"] },
    flavor: { value: { eng: "Drip-drop." } },
    sources: { value: [source] },
  } as unknown as Clothing;

  it.each([furniture, clothing])("shows no machine-shaped text for %s", (piece) => {
    const text = visibleText(piece);
    expect(text).not.toMatch(/https?:/);
    expect(text).not.toMatch(/\b[a-z]+:[a-z0-9-]+\b/);
    expect(text).not.toMatch(/testMarked|\blive\b|giftProfile|1\.5x1/);
    expect(text).toContain("White");
    expect(text).toContain("Glenn's Goods: 220 Dough");
  });

  it("links shared tags to the list of the page it is on", () => {
    const info = gameInfo(clothing, dictionary, "eng", labels, String);
    const html = info.rows.map((row) => renderToStaticMarkup(<>{row.value}</>)).join(" ");
    expect(html).toContain('href="/clothing?color=white"');
    const onFurniture = gameInfo(furniture, dictionary, "eng", labels, String);
    expect(onFurniture.rows.map((row) => renderToStaticMarkup(<>{row.value}</>)).join(" ")).toContain(
      'href="/furniture?color=white"',
    );
  });
});

describe("currency facts on a page", () => {
  const archiboo = {
    ...base,
    kind: "currency",
    name: { eng: "Snowspring Archiboo" },
    gameDescription: { value: { eng: "Born in the magical spring waters.\nThey like snowflakes." } },
    gameHelp: { value: [{ eng: "Appearances are tied to Vitality.\nOnce tired they rest." }] },
    sources: { value: [{ type: "tag", label: { eng: "Daily Footprint Activities" } }] },
    usedFor: {
      value: [
        { label: { eng: "Neighbor Keepsakes" } },
        { label: { eng: "Glenn's Goods" }, entity: { kind: "shop", id: "shop.glenns-goods" } },
      ],
    },
    seasonEnd: {
      value: {
        convertsTo: { kind: "currency", id: "currency.200003" },
        warningDays: 7,
        warning: { eng: "The season is ending in 7 days." },
        message: { eng: "The season has ended." },
      },
    },
  } as unknown as Currency;

  it("splits the game's text into paragraphs and keeps the entity link for resolving", () => {
    const facts = currencyFacts(archiboo, "eng");
    expect(facts.inGame).toEqual(["Born in the magical spring waters.", "They like snowflakes."]);
    expect(facts.help).toEqual(["Appearances are tied to Vitality.", "Once tired they rest."]);
    expect(facts.obtain).toEqual(["Daily Footprint Activities"]);
    expect(facts.uses[1].entity).toEqual({ kind: "shop", id: "shop.glenns-goods" });
    expect(facts.seasonEnd?.to.id).toBe("currency.200003");
  });

  it("carries no machine-shaped text in anything a reader sees", () => {
    const facts = currencyFacts(archiboo, "eng");
    const seen = [
      ...facts.inGame,
      ...facts.help,
      ...facts.obtain,
      ...facts.uses.map((use) => use.label),
      facts.seasonEnd?.warning,
      facts.seasonEnd?.message,
    ].join(" ");
    expect(seen).not.toMatch(/https?:/);
    expect(seen).not.toMatch(/\b[a-z]+\.[0-9]{3,}\b/);
    expect(seen).not.toMatch(/\b(?:currency|shop|tag):[a-z0-9-]+/);
    expect(seen).not.toMatch(/<[a-z]/i);
  });

  it("falls back to English and to nothing when a field is missing", () => {
    expect(currencyFacts(archiboo, "fra").inGame[0]).toBe("Born in the magical spring waters.");
    const bare = currencyFacts({ ...base, kind: "currency", name: { eng: "Dough" } } as unknown as Currency, "eng");
    expect(bare).toEqual({ inGame: [], help: [], obtain: [], uses: [], seasonEnd: null });
  });
});
