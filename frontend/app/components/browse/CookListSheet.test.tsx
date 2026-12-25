import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CARP, ENTITIES, RECIPES, WOOD, craft, dish, forage } from "@/lib/cook-list-fixtures";
import type { CookPicks } from "@/lib/cook-list";
import { buildRecipeFinder } from "@/lib/recipe-finder";
import eng from "@/messages/eng.json";

const store = vi.hoisted(() => ({ picks: {} as CookPicks }));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, className }: { href: string; children: unknown; className?: string }) => (
    <a href={href} className={className}>
      {children as never}
    </a>
  ),
}));

vi.mock("./cook-list-store", async (original) => ({
  ...(await original<typeof import("./cook-list-store")>()),
  useCookList: () => ({ picks: store.picks, saving: true, undo: null }),
}));

import { CookListSheet } from "./CookListSheet";

const DYES = ["Red", "Orange", "Yellow", "Green", "Blue", "Purple"].map((color, at) =>
  forage(String(30 + at), `${color} Moss Rose`),
);
const PICTURED = new Set([WOOD.id, CARP.id, ...DYES.map((entity) => entity.id)]);
const withPicture = <T extends { id: string }>(entity: T): T =>
  PICTURED.has(entity.id) ? { ...entity, icon: `https://pictures.test/${entity.id}.webp` } : entity;

const finder = buildRecipeFinder({
  recipes: [
    ...RECIPES,
    dish("211", "Dreamy Stew", "Produce or Meat (Stellar) + Produce or Meat + Produce or Meat"),
    craft("401", "DIY Bench", [{ entity: WOOD, qty: 5 }]),
    craft("403", "Five Flowers", DYES.slice(0, 5).map((entity) => ({ entity, qty: 1 }))),
    craft("402", "Flower Box", DYES.map((entity, at) => ({ entity, qty: at + 1 }))),
  ],
  entities: [...ENTITIES, ...DYES].map(withPicture),
  cooking: null,
  locale: "eng",
});

const plainText = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function sheetFor(amounts: Record<string, number>, loaded = true): string {
  store.picks = Object.fromEntries(
    Object.entries(amounts).map(([key, servings]) => [
      key,
      { servings, name: finder.recipes.find((each) => each.key === key)?.name ?? "Feast Stew" },
    ]),
  );
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="eng" messages={eng} timeZone="UTC">
      <CookListSheet
        onClose={() => {}}
        data={loaded ? finder : null}
        siteKeys={new Set()}
        failed={false}
        onRetry={() => {}}
      />
    </NextIntlClientProvider>,
  );
}

function rowsFor(amounts: Record<string, number>, loaded = true) {
  const html = sheetFor(amounts, loaded);
  return html
    .slice(html.indexOf("Your recipes ("))
    .split(/<li class="grid /)
    .slice(1)
    .map((row) => {
      const needs = [...row.matchAll(/<button[^>]*data-need=.*?<\/button>/g)].map(([button]) => ({
        spoken: button.match(/aria-label="([^"]*)"/)?.[1],
        shown: plainText(button),
        picture: button.match(/<img[^>]*src="([^"]*)"/)?.[1],
        drawing: button.includes("<svg"),
        mark: button.match(/<svg[^>]*data-tier="([^"]*)"/)?.[1],
        readable: plainText(button.replace(/<span aria-hidden[^>]*>.*?<\/span>/g, "")),
      }));
      return {
        needs,
        listName: row.match(/<ul aria-label="([^"]*)"/)?.[1],
        spoken: needs.map((need) => need.spoken),
        shown: needs.map((need) => need.shown),
        outsideNeeds: plainText(`<li ${row.replace(/<ul.*?<\/ul>/g, "")}`),
        controls: [...row.matchAll(/<(?:button|input)[^>]*aria-label="([^"]*)"/g)].map((match) => match[1]),
        nameAt: row.indexOf(">", row.indexOf("font-extrabold")),
        needsAt: row.indexOf("<ul"),
        controlsAt: row.indexOf("Make "),
        amount: row.match(/<input[^>]*value="(\d+)"/)?.[1],
      };
    });
}

beforeEach(() => {
  store.picks = {};
});

describe("the title of the list", () => {
  const titleOf = (amounts: Record<string, number>) => plainText(sheetFor(amounts).match(/<h2.*?<\/h2>/)?.[0] ?? "");

  it("names the kind of list only while there is something on it", () => {
    expect(titleOf({ "401": 1 })).toBe("Your crafting list");
    expect(titleOf({ "204": 1 })).toBe("Your cooking list");
    expect(titleOf({})).toBe("Your list");
  });
});

describe("what each recipe on the list needs", () => {
  it("shows a pictured material as its picture and amount, and names it for screen readers", () => {
    const [row] = rowsFor({ "401": 1 });
    expect(row.listName).toBe("What DIY Bench needs");
    expect(row.needs).toEqual([
      {
        spoken: "Broken Wood times 5",
        shown: "×5",
        picture: `https://pictures.test/${WOOD.id}.webp`,
        drawing: false,
        readable: "",
      },
    ]);
  });

  it("says each need once, on its button only", () => {
    const [row] = rowsFor({ "400": 1 });
    expect(row.outsideNeeds).toBe("Harvest Chair");
    expect(row.needs.map((need) => need.readable)).toEqual(["", ""]);
  });

  it.each([1, 2, 3, 12])("multiplies all five amounts when making %i", (times) => {
    const [row] = rowsFor({ "403": times });
    expect(row.amount).toBe(String(times));
    expect(row.shown).toEqual(Array(5).fill(`×${times}`));
    expect(row.spoken).toEqual(DYES.slice(0, 5).map((entity) => `${entity.name.eng} times ${times}`));
  });

  it("names slots and grades the way the combined list does", () => {
    const [stew, flower, rare] = rowsFor({ "204": 1, "202": 1, "211": 2 });
    expect(flower.spoken).toEqual(["Flower or Fruit times 1", "Milk times 1"]);
    expect(rare.spoken).toEqual(["Any Freshwater Fish (Rare) times 1", "Any Grains times 1"]);
    expect(stew.spoken).toEqual(["Produce or Meat (Stellar) times 2", "Produce or Meat times 4"]);
  });

  it("writes the name in place of a missing picture", () => {
    const [row] = rowsFor({ "400": 1 });
    expect(row.shown).toEqual(["×5", "Stone ×2"]);
    expect(row.needs[1]).toMatchObject({ picture: undefined, drawing: false });
  });

  it("marks the grade on the plain picture and only there", () => {
    const [dreamy, plain, rare] = rowsFor({ "201": 1, "202": 1, "207": 1 });
    const picture = `https://pictures.test/${CARP.id}.webp`;
    expect(rare.needs[0]).toMatchObject({ spoken: "Any Freshwater Fish (Rare) times 1", picture, mark: "rare" });
    expect(plain.needs[0]).toMatchObject({ spoken: "Any Freshwater Fish times 1", picture, mark: undefined });
    expect(dreamy.needs[0]).toMatchObject({ picture, mark: "stellar" });
  });

  it("puts the name first, then every ingredient, then the controls", () => {
    const [row] = rowsFor({ "402": 1 });
    expect(row.nameAt).toBeGreaterThan(-1);
    expect(row.needsAt).toBeGreaterThan(row.nameAt);
    expect(row.controlsAt).toBeGreaterThan(row.needsAt);
    expect(row.controls).toEqual([
      ...DYES.map((entity, at) => `${entity.name.eng} times ${at + 1}`),
      "Make Flower Box one time fewer",
      "Times to make Flower Box",
      "Make Flower Box one time more",
      "Remove Flower Box from your list",
    ]);
  });

  it("keeps each recipe's own share when cooking and crafting are mixed", () => {
    const rows = rowsFor({ "400": 1, "401": 2, "200": 2 });
    expect(rows.map((row) => row.spoken)).toEqual([
      ["Broken Wood times 10"],
      ["Broken Wood times 5", "Stone times 2"],
      ["Milk times 2", "Egg times 4"],
    ]);
  });

  it("adds no list when the ingredients are unknown or still loading", () => {
    for (const [row] of [rowsFor({ "300": 1 }), rowsFor({ "401": 1 }, false)]) {
      expect(row).toMatchObject({ needs: [], needsAt: -1 });
      expect(row.controls).toHaveLength(4);
    }
  });
});
