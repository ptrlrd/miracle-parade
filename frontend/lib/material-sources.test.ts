import { describe, expect, it } from "vitest";
import { materialSource } from "@/lib/material-sources";
import type { Where } from "@/lib/where";
import type { Entity } from "@/types/game-data";

const row = (label: string, value: string) => ({ label: { eng: label }, value: { eng: value } });
const material = (extra: ReturnType<typeof row>[] = [], more: object = {}) => ({ kind: "forage", extra, ...more }) as unknown as Entity;
const named = (...names: string[]) => names.map((eng) => ({ ref: null, name: { eng } }));
const where = (found: object) => ({ droppedBy: [], places: [], planets: [], ...found }) as unknown as Where;

describe("where a crafting material comes from", () => {
  it("names three places at most and counts the rest", () => {
    const source = materialSource(material(), where({ places: named("A", "B", "C"), planets: named("D") }), "eng");
    expect(source).toMatchObject({ type: "named", named: named("A", "B", "C"), more: 1 });
  });

  it("names the trees for wood and the islets for ore", () => {
    const tree = { ...named("Fir")[0], method: "chop" };
    expect(materialSource(material(), where({ droppedBy: [tree], planets: named("Hexia") }), "eng")).toMatchObject({ named: [{ name: { eng: "Fir" } }] });
    const deposit = { ...named("Iron Deposit")[0], method: "mine" };
    expect(materialSource(material(), where({ droppedBy: [deposit], places: named("Snowmine Islet") }), "eng")).toMatchObject({
      named: [{ name: { eng: "Snowmine Islet" } }],
    });
  });

  it("falls back to how the game says you get it, without its notes", () => {
    expect(materialSource(material([row("Obtained from", "Recommended: Digging Up Dirt Mounds (Chance)")]), null, "eng")).toEqual({
      type: "text",
      text: "Digging Up Dirt Mounds",
    });
    expect(materialSource(material(), null, "eng")).toBeNull();
  });

  it("names a creature's planets", () => {
    const beetle = material([], { kind: "critter", spawn: [{ biomes: [{ kind: "planetoid", id: "planetoid.hexia" }] }] });
    expect(materialSource(beetle, null, "eng")).toMatchObject({ type: "refs", refs: [{ id: "planetoid.hexia" }] });
  });
});
