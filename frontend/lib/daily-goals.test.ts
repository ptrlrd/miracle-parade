import { describe, expect, it } from "vitest";
import type { LoadedSection } from "@/lib/data-blocks";
import { goalPage, linkGoals, sharedReward, withoutReward } from "@/lib/daily-goals";

const pages: Record<string, string> = { Civilla: "/npcs/civilla", "Medium Eco Aquarium": "/furniture/medium-eco-aquarium" };
const hrefOf = (name: string) => pages[name] ?? null;
const go = (goal: string) => goalPage(goal, hrefOf);

describe("where a daily task leads", () => {
  it.each([
    ["Show off a shore-dweller at the Galactic Bazaar", "#show-off"],
    ["Show off a fish to a Neighbor", "#show-off"],
    ["Catch Rare insects", "/tools/catch-now"],
    ["Beachcomb and catch shore-dwellers", "/tools/catch-now"],
    ["Sell fish to Glenn", "/shops/glenns-goods"],
    ["Cook with fish", "/recipes"],
    ["Fish on an Islet", "/islets"],
    ["Craft a Medium Eco Aquarium", "/furniture/medium-eco-aquarium"],
    ["Craft potted plants", "/tools/crafting-calculator"],
    ["Play the Hat-Trick Magic Wheel", "/npcs/civilla"],
    ["Complete StarDash orders", "#stardash"],
    ["Go mining today", "/guides/tree-sap-bamboo-wood"],
  ])("%s", (goal, href) => expect(go(goal)).toBe(href));

  it("stays plain text when no page helps or the named page is missing", () => {
    expect(go("Chat with Neighbors")).toBeNull();
    expect(go("Collect crafting materials")).toBeNull();
    expect(go("Give flowers at the Galactic Bazaar")).toBeNull();
    expect(go("Craft a Medium Eco Terrarium")).toBeNull();
  });
});

const rewarded = (qtys: number[], names = qtys.map(() => "Archiboo")): LoadedSection => ({
  id: "footprints",
  title: "Sets",
  columns: [
    { key: "goal", type: "text", label: "What to do" },
    { key: "reward", type: "items", label: "Reward" },
  ],
  rows: qtys.map(() => ["Afficher un poisson", [{ name: "Archiboo" }]]),
  source: {
    id: "footprints",
    title: {},
    columns: [],
    rows: qtys.map((qty, at) => ({ goal: { eng: "Show off a fish to a Neighbor" }, reward: [{ qty, name: { eng: names[at] } }] })),
  },
});

describe("a list of daily tasks", () => {
  it("links the task in the reader's language by its English goal", () => {
    expect(linkGoals(rewarded([1]), "goal", hrefOf).rows[0][0]).toEqual([{ name: "Afficher un poisson", href: "#show-off" }]);
    expect(linkGoals(rewarded([1]), "task", hrefOf).rows[0][0]).toBe("Afficher un poisson");
  });

  it("says a reward once only when every task pays the same", () => {
    expect(sharedReward(rewarded([1, 1, 1]), "eng")).toEqual({ name: "Archiboo", count: 1 });
    expect(sharedReward(rewarded([5, 8]), "eng")).toBeNull();
    expect(sharedReward(rewarded([1, 1], ["Archiboo", "Ticket"]), "eng")).toBeNull();
    expect(sharedReward({ source: { id: "x", title: {}, columns: [], rows: [{}, {}] } }, "eng")).toBeNull();
  });

  it("then leaves the reward column out", () => {
    const section = withoutReward(rewarded([1, 1]));
    expect(section.columns.map((column) => column.key)).toEqual(["goal"]);
    expect(section.rows).toEqual([["Afficher un poisson"], ["Afficher un poisson"]]);
  });
});
