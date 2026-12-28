import { describe, expect, it } from "vitest";
import {
  APPLE,
  CARP,
  COD,
  CRAB,
  EGG,
  MEAT,
  MILK,
  RARE_CARP,
  ROSE,
  SHRIMP,
  TOMATO,
  WHEAT,
  WOOD,
  buildFixtureFinder,
} from "./cook-list-fixtures";
import {
  asText,
  countedRecipes,
  buildCookList,
  cookIndex,
  overlaps,
  subtractHeld,
  totalNeeds,
  type CookLine,
  type CookPicks,
} from "./cook-list";

const finder = buildFixtureFinder();
const index = cookIndex(finder);

const pick = (entries: Record<string, number>): CookPicks =>
  Object.fromEntries(
    Object.entries(entries).map(([key, servings]) => [
      key,
      { servings, name: finder.recipes.find((each) => each.key === key)?.name ?? `Dish ${key}` },
    ]),
  );

const build = (
  picks: CookPicks,
  held: Record<string, number> = {},
  siteKeys?: ReadonlySet<string>,
) => buildCookList({ picks, finder, held, siteKeys });

const lineFor = (lines: readonly CookLine[], name: string, grade?: number) =>
  lines.find((line) => line.names.join(" or ") === name && line.grade === grade)!;

describe("adding up needs", () => {
  it("multiplies each dish by its servings and merges equal slots across dishes", () => {
    const total = totalNeeds(pick({ "200": 2, "209": 1 }), index);
    expect(lineFor(total.lines, "Milk")).toMatchObject({ need: 3, left: 3, have: 0, kind: "exact" });
    expect(lineFor(total.lines, "Egg")).toMatchObject({ need: 4, kind: "exact" });
    expect(lineFor(total.lines, "Tomato").need).toBe(1);
    expect(total.picked).toBe(2);
    expect(total.making).toBe(3);
  });

  it("sorts the four kinds of line and keeps wide slots out of the others", () => {
    const list = build(pick({ "200": 1, "201": 1, "204": 1, "205": 1 }));
    const [section] = list.sections;
    expect(section.section).toBe("ingredients");
    expect(section.toGet.exact.map((line) => line.names[0])).toEqual(["Egg", "Milk"]);
    expect(section.toGet.any.map((line) => line.names[0]).sort()).toEqual(["Freshwater Fish", "Grains"]);
    expect(section.toGet.either.map((line) => line.names.join("|"))).toEqual(["Flower|Fruit"]);
    expect(section.toGet.wide).toHaveLength(1);
    expect(section.toGet.wide[0]).toMatchObject({ need: 2, kind: "wide" });
  });

  it("does not call a slot wide because it accepts many ingredients", () => {
    const list = build(pick({ "201": 1, "203": 1, "204": 1 }));
    const kinds = new Map(list.sections[0].toGet.any.map((line) => [line.names[0], line.kind]));
    expect(kinds.get("Freshwater Fish")).toBe("any");
    expect(kinds.get("Seafood")).toBe("any");
    expect(list.sections[0].toGet.wide).toEqual([]);
    expect(list.sections[0].toGet.either[0].kind).toBe("either");
  });

  it("keeps normal and rare slots as separate lines and tags the grade", () => {
    const total = totalNeeds(pick({ "201": 1, "202": 1 }), index);
    const normal = total.lines.filter((line) => line.names[0] === "Freshwater Fish");
    expect(normal).toHaveLength(2);
    expect(normal.map((line) => line.grade).sort()).toEqual([2, undefined]);
    expect(normal.every((line) => line.need === 1)).toBe(true);
  });

  it("puts crafting materials in their own section", () => {
    const list = build(pick({ "400": 2, "200": 1 }));
    expect(list.sections.map((each) => each.section)).toEqual(["ingredients", "materials"]);
    const materials = list.sections[1].toGet.exact;
    expect(materials.map((line) => [line.names[0], line.need])).toEqual([
      ["Broken Wood", 10],
      ["Stone", 4],
    ]);
  });

  it("handles dishes without known ingredients and recipes that disappeared", () => {
    const picks: CookPicks = {
      ...pick({ "200": 1, "300": 1 }),
      "500": { servings: 1, name: "Midnight Cake" },
      "501": { servings: 3, name: "Hidden Card" },
    };
    const list = build(picks, {}, new Set(["501"]));
    expect(list.unknown.map((each) => each.name).sort()).toEqual(["Feast Stew", "Hidden Card"]);
    expect(list.gone).toEqual([{ key: "500", name: "Midnight Cake" }]);
    expect(list.picked).toBe(4);
    expect(list.making).toBe(6);
    const rows = new Map(list.rows.map((row) => [row.key, row.state]));
    expect(rows.get("300")).toBe("unknown");
    expect(rows.get("500")).toBe("gone");
    expect(list.sections[0].toGet.exact.map((line) => line.names[0])).toEqual(["Egg", "Milk"]);
    expect(list.things).toBe(3);
  });

  it("tells dishes with no known ingredients from cards with no known materials", () => {
    const list = build(
      { "300": { servings: 1, name: "Feast Stew" }, "700": { servings: 1, name: "Inspo Card: Bare" } },
      {},
      new Set(["700"]),
    );
    const states = new Map(list.rows.map((row) => [row.key, row.state]));
    expect(states.get("300")).toBe("unknown");
    expect(states.get("700")).toBe("unknownMaterials");
  });

  it("clamps absurd servings", () => {
    const total = totalNeeds({ "200": { servings: 5000, name: "Pudding" } }, index);
    expect(total.making).toBe(99);
    expect(lineFor(total.lines, "Milk").need).toBe(99);
  });
});

describe("overlap notes", () => {
  it("points a narrower line at the wider one and never merges them", () => {
    const total = totalNeeds(pick({ "203": 1 }), index);
    const found = overlaps(total.lines, finder.ingredients);
    const shrimp = lineFor(total.lines, "Shrimp");
    const seafood = lineFor(total.lines, "Seafood");
    expect(total.lines).toHaveLength(2);
    expect(found.any).toBe(true);
    expect(found.notes.get(shrimp.id)).toEqual({ line: shrimp.id, toward: seafood.id });
    expect(found.notes.has(seafood.id)).toBe(false);
  });

  it("does not link a shrimp to the fish slot", () => {
    const total = totalNeeds(pick({ "201": 1, "203": 1 }), index);
    const found = overlaps(total.lines, finder.ingredients);
    const shrimp = lineFor(total.lines, "Shrimp");
    expect(found.notes.get(shrimp.id)?.toward).toBe(lineFor(total.lines, "Seafood").id);
  });

  it("reports nothing when no ingredient fits two lines", () => {
    const found = overlaps(totalNeeds(pick({ "201": 1 }), index).lines, finder.ingredients);
    expect(found.any).toBe(false);
    expect(found.notes.size).toBe(0);
  });

  it("says an exact item also counts toward a wider group", () => {
    const total = totalNeeds(pick({ "209": 1, "210": 1 }), index);
    const found = overlaps(total.lines, finder.ingredients);
    expect(found.notes.get(lineFor(total.lines, "Milk").id)?.toward).toBe(lineFor(total.lines, "Dairy").id);
    expect(found.notes.size).toBe(1);
  });

  it("skips the note between a rare slot and the same normal slot but still flags overlap", () => {
    const total = totalNeeds(pick({ "201": 1, "202": 1 }), index);
    const found = overlaps(total.lines, finder.ingredients);
    expect(found.any).toBe(true);
    expect(found.notes.size).toBe(0);
  });
});

describe("taking held ingredients off", () => {
  const medley = pick({ "205": 1 });

  it("subtracts the quantity held and keeps the rest", () => {
    const list = build(pick({ "200": 3 }), { [MILK.id]: 2, [EGG.id]: 10 });
    expect(lineFor(list.sections[0].toGet.exact, "Milk")).toMatchObject({ need: 3, have: 2, left: 1 });
    expect(list.sections[0].covered.map((line) => line.names[0])).toEqual(["Egg"]);
    expect(list.things).toBe(1);
  });

  it("never uses one held item twice", () => {
    const list = build(pick({ "200": 1, "209": 1 }), { [MILK.id]: 1 });
    expect(lineFor(list.sections[0].toGet.exact, "Milk")).toMatchObject({ need: 2, have: 1, left: 1 });
    const shell = build(pick({ "203": 1 }), { [SHRIMP.id]: 1 });
    const lines = shell.sections[0].toGet;
    expect(lineFor(lines.any, "Shrimp")).toBeUndefined();
    expect(lineFor(shell.sections[0].covered, "Shrimp").have).toBe(1);
    expect(lineFor(lines.any, "Seafood")).toMatchObject({ need: 2, have: 0, left: 2 });
  });

  it("moves an item to another line when that frees a need", () => {
    const list = build(pick({ "203": 1 }), { [SHRIMP.id]: 1, [CRAB.id]: 1 });
    expect(lineFor(list.sections[0].covered, "Shrimp").left).toBe(0);
    expect(lineFor(list.sections[0].toGet.any, "Seafood")).toMatchObject({ have: 1, left: 1 });
    const order = build(pick({ "203": 1 }), { [CRAB.id]: 1, [SHRIMP.id]: 1 });
    expect(order.things).toBe(list.things);
  });

  it("fills specific needs before wide ones", () => {
    const together = pick({ "205": 1, "209": 1 });
    const one = build(together, { [MILK.id]: 1 });
    expect(one.sections[0].covered.map((line) => line.names[0])).toContain("Milk");
    const wide = one.sections[0].toGet.wide[0];
    expect(wide).toMatchObject({ need: 2, have: 0, left: 2 });
    const two = build(together, { [MILK.id]: 2 });
    expect(two.sections[0].toGet.wide[0]).toMatchObject({ have: 1, left: 1 });
  });

  it("counts a wide slot as still to get only when nothing held can fill it", () => {
    expect(build(medley, { [CARP.id]: 2 }).things).toBe(0);
    expect(build(medley, {}).things).toBe(2);
    expect(build(medley, { [CARP.id]: 1 }).things).toBe(1);
    expect(build(medley, { [WOOD.id]: 5 }).things).toBe(2);
    expect(build(medley, { [WHEAT.id]: 5 }).things).toBe(0);
    expect(build(medley, { [TOMATO.id]: 1, [MEAT.id]: 1 }).things).toBe(0);
    expect(build(medley, { [APPLE.id]: 1, [ROSE.id]: 1 }).things).toBe(0);
  });

  it("does not let a plain fish fill a rare slot, but a rare one fills a plain slot", () => {
    const rare = pick({ "202": 1 });
    expect(build(rare, { [CARP.id]: 1 }).sections[0].toGet.any.map((l) => l.grade)).toContain(2);
    expect(build(rare, { [RARE_CARP.id]: 1, [WHEAT.id]: 1 }).things).toBe(0);
    const plain = pick({ "201": 1 });
    expect(build(plain, { [RARE_CARP.id]: 1, [WHEAT.id]: 1 }).things).toBe(0);
    expect(build(plain, { [COD.id]: 1, [WHEAT.id]: 1 }).things).toBe(1);
  });

  it("reports everything covered", () => {
    const list = build(pick({ "200": 1 }), { [MILK.id]: 1, [EGG.id]: 2 });
    expect(list.things).toBe(0);
    expect(list.sections[0].covered).toHaveLength(2);
    expect(Object.values(list.sections[0].toGet).flat()).toEqual([]);
  });

  it("counts only the recipes it could add up", () => {
    const mixed: CookPicks = { ...pick({ "200": 1, "300": 1 }), "500": { servings: 1, name: "Lost" } };
    const list = build(mixed, { [MILK.id]: 1, [EGG.id]: 2 });
    expect(list.things).toBe(0);
    expect(countedRecipes(list)).toBe(1);
    expect(countedRecipes(build(pick({ "300": 1 })))).toBe(0);
  });

  it("ignores held items nothing in the list uses", () => {
    const total = totalNeeds(pick({ "200": 1 }), index);
    const result = subtractHeld(total.lines, { [WHEAT.id]: 4 }, index.ingredients);
    expect(result.used).toBe(0);
    expect(result.lines.map((line) => line.left)).toEqual(total.lines.map((line) => line.need));
  });
});

describe("plain text copy", () => {
  it("lists what is still to get, what is covered and the recipes", () => {
    const list = build(pick({ "200": 2, "204": 1, "201": 1 }), { [MILK.id]: 5, [WHEAT.id]: 1 });
    const text = asText(list, {
      title: `Cooking list (${list.picked} recipes)`,
      stillToGet: "Still to get",
      covered: "Already covered",
      recipes: "Recipes",
      notCounted: (names) => `Not counted: ${names}`,
      lineName: (line) => line.names.join(" or ") + (line.grade ? " (Rare)" : ""),
    });
    expect(text).toBe(
      [
        "Cooking list (3 recipes)",
        "Still to get",
        "Egg x4",
        "Freshwater Fish x1",
        "Flower or Fruit x1",
        "Already covered",
        "Milk x3",
        "Grains x1",
        "Recipes",
        "Fish Pie x1",
        "Flower Tart x1",
        "Pudding x2",
      ].join("\n"),
    );
  });

  it("names unknown dishes and leaves out recipes that are gone", () => {
    const picks: CookPicks = { ...pick({ "300": 1 }), "500": { servings: 1, name: "Lost" } };
    const text = asText(build(picks), {
      title: "T",
      stillToGet: "S",
      covered: "C",
      recipes: "R",
      notCounted: (names, count) => `Not counted (${count}): ${names}`,
      lineName: (line) => line.names[0],
    });
    expect(text).toBe("T\nNot counted (1): Feast Stew\nR\nFeast Stew x1");
  });
});

describe("a very large list", () => {
  it("adds up 450 picks with 400 held ingredients well inside a second", () => {
    const recipes = Array.from({ length: 450 }, (_, at) => ({
      ...finder.recipes[at % 4],
      key: `big${at}`,
      name: `Dish ${at}`,
    }));
    const ingredients = Array.from({ length: 400 }, (_, at) => ({
      key: `item.${at}`,
      name: `Item ${at}`,
      groups: [`class:group${at % 20}`],
    }));
    const big = { ...finder, recipes, ingredients: [...finder.ingredients, ...ingredients] };
    const picks = Object.fromEntries(recipes.map((each, at) => [each.key, { servings: (at % 5) + 1, name: each.name }]));
    const held = Object.fromEntries([...finder.ingredients.map((each) => each.key), ...ingredients.map((each) => each.key)].map((key) => [key, 3]));
    const started = performance.now();
    const list = buildCookList({ picks, finder: big, held });
    const first = performance.now() - started;
    expect(list.picked).toBe(450);
    expect(first).toBeLessThan(1000);
    const again = performance.now();
    buildCookList({ picks, finder: big, held: {} });
    expect(performance.now() - again).toBeLessThan(1000);
  });
});
