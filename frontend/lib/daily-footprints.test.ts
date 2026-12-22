import { describe, expect, it } from "vitest";
import type { DataTable } from "./data-tables";
import { pickExamples, readDailyFootprints, taskPage } from "./daily-footprints";

const text = (eng: string, fra = `${eng} fr`) => ({ eng, fra });
const reward = (qty: number, name: string) => [{ qty, name: text(name) }];

function table(): DataTable {
  return {
    title: text("Daily tasks"),
    sections: [
      {
        id: "footprints",
        title: text("Daily Footprints sets"),
        columns: [],
        rows: [
          { set: 1, goal: text("Catch fish today"), task: text("An Angler's Calling"), reward: reward(1, "Archiboo") },
          { set: 1, goal: text("Buy seeds from Glenn"), task: text("Seed Shopping"), reward: reward(1, "Archiboo") },
          { set: 1, goal: text("Play the wheel"), task: text("Lucky Wheel"), reward: reward(1, "Archiboo") },
          { set: 1, goal: text("Chat"), task: text("Neighborly Chat"), reward: reward(1, "Archiboo") },
          { set: 2, goal: text("Catch fish today"), task: text("An Angler's Calling"), reward: reward(1, "Archiboo") },
          { set: 2, goal: text("Craft a bridge"), task: text("Bridge"), reward: reward(1, "Archiboo") },
          { set: 2, goal: text("Alt craft"), task: text("Alt"), note: text("Alternate"), reward: reward(1, "Archiboo") },
        ],
      },
      {
        id: "mingle",
        title: text("Daily Mingle"),
        columns: [],
        rows: [
          { task: text("Visit the Bazaar"), reward: reward(2, "Bazaar Jelly") },
          { task: text("Show off a fish"), reward: reward(2, "Bazaar Jelly") },
        ],
      },
    ],
  };
}

describe("daily footprints", () => {
  it("returns nothing without the table or its main section", () => {
    expect(readDailyFootprints(null, "eng")).toBeNull();
    expect(readDailyFootprints({ title: {}, sections: [] }, "eng")).toBeNull();
  });

  it("counts sets, tasks per set and mingle tasks", () => {
    const read = readDailyFootprints(table(), "eng")!;
    expect(read.sets.count).toBe(2);
    expect(read.perSet).toBe(4);
    expect(read.mingle.count).toBe(2);
    expect(read.starter.count).toBe(0);
    expect(read.starter.examples).toEqual([]);
  });

  it("reads distinct localized examples, rewards and links", () => {
    const read = readDailyFootprints(table(), "fra")!;
    expect(read.sets.reward).toBe("1 Archiboo fr");
    expect(read.mingle.reward).toBe("2 Bazaar Jelly fr");
    expect(read.sets.examples.map((example) => example.text)).toEqual([
      "Catch fish today fr",
      "Play the wheel fr",
      "Craft a bridge fr",
    ]);
    expect(read.sets.examples[0].href).toBe("/gallery");
    expect(read.sets.examples[1].href).toBeNull();
  });

  it("links a task type to the page where you do it", () => {
    expect(taskPage("Seed Shopping")).toBe("/shops/glenns-goods");
    expect(taskPage("Neighborly Display: Fish")).toBe("/neighbors");
    expect(taskPage("Furniture Shopping")).toBe("/shops/glenns-goods");
    expect(taskPage("Delivery Pro")).toBeNull();
  });

  it("spreads examples across the list", () => {
    expect(pickExamples([1, 2, 3, 4, 5, 6], 3)).toEqual([1, 3, 5]);
    expect(pickExamples([1, 2], 3)).toEqual([1, 2]);
  });
});
