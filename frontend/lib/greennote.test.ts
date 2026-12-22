import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import eng from "@/messages/eng.json";
import type { DataTable } from "@/lib/data-tables";
import { isPageRoute } from "@/lib/route-table";
import { STATIC_PATHS } from "@/lib/sitemap";
import { toolLink } from "@/lib/tool-links";
import type { Entity } from "@/types/game-data";
import {
  FARMING_GUIDES,
  SECTION_PLANS,
  TOOL_STRIP,
  entityRefs,
  farmingLevels,
  neededRefs,
  sectionHref,
  summaryFacts,
  type GreennoteTables,
  type Say,
} from "./greennote";

const say: Say = (key, values) => `${key}${values ? JSON.stringify(values) : ""}`;
const none = () => undefined;

const farming: DataTable = {
  title: { eng: "Farming" },
  sections: [
    {
      id: "levels",
      title: { eng: "Levels" },
      columns: [],
      rows: [
        { level: 3, goal: { eng: "Harvest 20" }, perk: { eng: "Mix" }, reward: [{ name: { eng: "Composter" }, qty: 1 }] },
        {
          level: 2,
          goal: { eng: "Upgrade" },
          perk: { eng: "Rare crops" },
          reward: [{ name: { eng: "Rice Seeds" }, qty: 5, ref: "forage.1" }],
        },
        { goal: { eng: "no level" } },
      ],
    },
    {
      id: "grades",
      title: { eng: "Grades" },
      columns: [],
      rows: [
        { grade: { eng: "Stunted" }, level: 1, how: { eng: "Poor care" } },
        { grade: { eng: "Plump" }, level: 2, how: { eng: "Group planting" } },
        { grade: { eng: "Strange" }, level: 2, how: { eng: "Luck" } },
        { grade: { eng: "Dreamcrown" }, level: 5, how: { eng: "Condition" } },
      ],
    },
    {
      id: "pests",
      title: { eng: "Pests" },
      columns: [],
      rows: [
        { points: 15, chance: 10 },
        { points: 35, chance: 30 },
        { points: 24, chance: 15 },
      ],
    },
    {
      id: "fertilizers",
      title: { eng: "Fertilizers" },
      columns: [],
      rows: [{ fertilizer: [{ name: { eng: "YieldBoost" } }], level: 3, effect: { eng: "More" } }],
    },
    {
      id: "odds-one-stage",
      title: { eng: "Odds" },
      columns: [],
      rows: [
        { points: 0, rare: 0, top: 0 },
        { points: 1000, rare: 4, top: 4 },
      ],
    },
    {
      id: "radiant-colors",
      title: { eng: "Radiant" },
      columns: [],
      rows: [{ crop: { eng: "Wheat" } }, { crop: { eng: "Wheat" } }, { crop: { eng: "Rice" } }],
    },
  ],
};

describe("farmingLevels", () => {
  it("orders levels, skips rows without one and keeps reward amounts", () => {
    const levels = farmingLevels(farming, "eng", none);
    expect(levels.map((level) => level.level)).toEqual([2, 3]);
    expect(levels[1].rewards).toEqual([{ name: "Composter", qty: 1 }]);
  });

  it("links a reward whose id resolves to an entity", () => {
    const entity = { id: "forage.1", slug: "rice-seeds", kind: "forage", name: { eng: "Rice Seeds" } } as unknown as Entity;
    const levels = farmingLevels(farming, "eng", (id) => (id === "forage.1" ? entity : undefined));
    expect(levels[0].rewards[0].href).toBe("/gallery/rice-seeds");
  });

  it("links a reward by its game id and lists the seeds and fertilizer a level unlocks", () => {
    const withIds: DataTable = {
      title: { eng: "Farming" },
      sections: [
        {
          id: "levels",
          title: { eng: "Levels" },
          columns: [],
          rows: [
            {
              level: 3,
              reward: [{ name: { eng: "Wheat Seeds" }, qty: 10, itemId: 30212 }],
              unlockedItems: [
                { name: { eng: "Wheat Seeds" }, itemId: 30212 },
                { name: { eng: "YieldBoost Fertilizer" }, itemId: 20080 },
              ],
            },
          ],
        },
      ],
    };
    const seeds = { id: "item.30212", slug: "wheat-seeds", kind: "item", name: { eng: "Wheat Seeds" } } as unknown as Entity;
    const [level] = farmingLevels(withIds, "eng", (id) => (id === "item.30212" ? seeds : undefined));
    expect(level.rewards[0].href).toBe("/items/wheat-seeds");
    expect(level.unlocked.map((item) => [item.name, item.href])).toEqual([
      ["Wheat Seeds", "/items/wheat-seeds"],
      ["YieldBoost Fertilizer", undefined],
    ]);
    expect(neededRefs({ farming: withIds })).toEqual([{ kind: "item", id: "item.30212" }, { kind: "item", id: "item.20080" }]);
  });

  it("shows no unlocked items and no extra ids when the data carries none", () => {
    expect(farmingLevels(farming, "eng", none).every((level) => level.unlocked.length === 0)).toBe(true);
  });

  it("returns nothing when the table or section is missing", () => {
    expect(farmingLevels(null, "eng", none)).toEqual([]);
    expect(farmingLevels({ title: {}, sections: [] }, "eng", none)).toEqual([]);
    expect(farmingLevels({ title: {}, sections: [{ id: "levels", title: {}, columns: [] } as never] }, "eng", none)).toEqual([]);
  });
});

describe("summaryFacts", () => {
  const tables: GreennoteTables = { farming };
  const facts = summaryFacts(tables, "eng", none, say);

  it("keeps the highest-level grades in table order", () => {
    expect(facts.grades.map((fact) => fact.label)).toEqual(["Plump", "Strange", "Dreamcrown"]);
    expect(facts.grades[2].tag).toBe('skillLevel{"level":5}');
  });

  it("finds the lowest and highest pest chance", () => {
    expect(facts.pests).toEqual([
      { label: "pestLow", detail: 'pestDetail{"points":15,"chance":10}' },
      { label: "pestHigh", detail: 'pestDetail{"points":35,"chance":30}' },
    ]);
  });

  it("reports the best odds row and counts radiant variants", () => {
    expect(facts.rare[0].detail).toBe('odds{"points":1000,"rare":4,"top":4}');
    expect(facts.rare[1].detail).toBe('radiant{"variants":3,"crops":2}');
  });

  it("lists fertilizers with their level", () => {
    expect(facts.fertilizers).toEqual([{ label: "YieldBoost", tag: 'skillLevel{"level":3}', detail: "More" }]);
  });

  it("leaves sections without data empty instead of failing", () => {
    expect(facts.stages).toEqual([]);
    expect(facts.flowers).toEqual([]);
    expect(facts.selling).toEqual([]);
    expect(facts.arbor).toEqual([]);
  });

  it("still renders the rest when a section is reshaped", () => {
    const reshaped: GreennoteTables = {
      farming: { ...farming, sections: farming.sections.map((s) => (s.id === "pests" ? { ...s, rows: [{ points: "x" }] } : s)) },
    };
    const out = summaryFacts(reshaped, "eng", none, say);
    expect(out.pests).toEqual([]);
    expect(out.grades).toHaveLength(3);
  });

  it("groups crops by stage count and counts other plants", () => {
    const out = summaryFacts(
      {
        "crop-grades": {
          title: {},
          sections: [
            {
              id: "crops",
              title: {},
              columns: [],
              rows: [
                { crop: { eng: "Wheat" }, stages: 1 },
                { crop: { eng: "Tomato" }, stages: 2 },
                { crop: { eng: "Rice" }, stages: 1 },
              ],
            },
          ],
        },
        "growth-stages": { title: {}, sections: [{ id: "trees", title: {}, columns: [], rows: [{}, {}] }] },
      },
      "eng",
      none,
      say,
    );
    expect(out.stages.map((fact) => fact.detail)).toEqual(["Wheat, Rice", "Tomato", 'plants{"trees":2,"shrubs":0,"flowers":0}']);
  });

  it("lists every crop, best base price first", () => {
    const out = summaryFacts(
      {
        "greenmarket-crops": {
          title: {},
          sections: [
            {
              id: "crops",
              title: {},
              columns: [],
              rows: [
                { crop: [{ name: { eng: "Wheat" } }], base: 12, min: 6, max: 24 },
                { crop: [{ name: { eng: "Melon" } }], base: 30, min: 15, max: 60 },
                { crop: [{ name: { eng: "Corn" } }], base: 20, min: 10, max: 40 },
              ],
            },
          ],
        },
      },
      "eng",
      none,
      say,
    );
    expect(out.selling.map((fact) => fact.label)).toEqual(["marketLabel", "Melon", "Corn", "Wheat"]);
  });
});

describe("references", () => {
  it("keeps only ids that name a known kind", () => {
    expect(entityRefs(["forage.1", "forage.1", "bogus.2", "crop.3"])).toEqual([
      { kind: "forage", id: "forage.1" },
      { kind: "crop", id: "crop.3" },
    ]);
  });

  it("asks only for ids the levels and first flower pair use", () => {
    expect(neededRefs({ farming })).toEqual([{ kind: "forage", id: "forage.1" }]);
    expect(neededRefs({})).toEqual([]);
  });
});

describe("page registration", () => {
  it("is a page route, in the sitemap and a tool card", () => {
    expect(isPageRoute("/greennote")).toBe(true);
    expect(STATIC_PATHS).toContain("/greennote");
    expect(toolLink("/greennote")?.key).toBe("greennote");
    expect(existsSync(join(__dirname, "..", "app", "[locale]", "greennote", "page.tsx"))).toBe(true);
  });

  it("links tools that exist and words every section in English", () => {
    for (const href of TOOL_STRIP) expect(toolLink(href)).toBeDefined();
    for (const plan of SECTION_PLANS) {
      expect(eng.greennote.sections[plan.id].title.trim()).not.toBe("");
      expect(eng.greennote.sections[plan.id].lead.trim()).not.toBe("");
      for (const href of plan.tools) expect(toolLink(href)).toBeDefined();
      expect(sectionHref(plan)).toMatch(/^\/[a-z-]+(\/[a-z-]+)?(#[a-z-]+)?$/);
    }
    expect(new Set(FARMING_GUIDES).size).toBe(FARMING_GUIDES.length);
  });
});
