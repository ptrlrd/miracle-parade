import { describe, expect, it } from "vitest";
import type { VoyageZone } from "@/app/components/tools/VoyageGuide";
import { summarizeKinds } from "@/lib/starsea-kinds";

function islet(name: string, kindKey: string, creatures: string[], specialties: string[]): VoyageZone["islets"][number] {
  return {
    name,
    kind: kindKey,
    kindKey,
    id: null,
    icon: "",
    spot: null,
    unlock: "",
    tiers: [],
    creatures: creatures.map((each) => ({ name: each, href: `/gallery/${each}` })),
    specialties: specialties.map((each) => ({ name: each, href: `/gallery/${each}` })),
    skill: "",
    companions: [],
  };
}

const zones: VoyageZone[] = [
  {
    id: "a",
    title: "A",
    map: null,
    islets: [islet("One", "Ore", ["x"], ["quartz", "iron"]), islet("Two", "Crop", ["y"], ["plum"])],
  },
  { id: "b", title: "B", map: null, islets: [islet("Three", "Ore", ["x", "z"], ["iron", "gold"])] },
];

describe("summarizeKinds", () => {
  it("groups islets by kind in first-seen order", () => {
    expect(summarizeKinds(zones).map((entry) => entry.kindKey)).toEqual(["Ore", "Crop"]);
  });

  it("lists each islet once and every specialty once", () => {
    const ore = summarizeKinds(zones)[0];
    expect(ore.islets).toEqual(["One", "Three"]);
    expect(ore.specialties.map((thing) => thing.name)).toEqual(["quartz", "iron", "gold"]);
    expect(ore.creatureCount).toBe(2);
  });
});
