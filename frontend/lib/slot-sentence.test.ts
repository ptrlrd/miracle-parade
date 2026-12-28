import { describe, expect, it } from "vitest";
import eng from "../messages/eng.json";
import { slotContents } from "./produce-meat";
import { slotSentence } from "./slot-sentence";

describe("the sentence under an open slot", () => {
  it("names what a slot takes and what its grade means, without suggesting meat or fish for the Blender", () => {
    const said = (name: string, cookware?: string) => {
      const key = slotSentence(slotContents(name)!, cookware).replace("dish.", "");
      return (eng.dish as Record<string, string>)[key];
    };
    for (const each of ["fruit", "grains", "mushrooms", "flowers", "shellfish", "fish", "eggs", "milk", "meat"]) {
      expect(said("Produce or Meat", "Cooking Pot")).toContain(each);
    }
    for (const slot of ["Produce or Meat", "Produce or Meat (Rare)", "Produce or Meat (Stellar)"]) {
      expect(said(slot, "Blender")).toBeTruthy();
      expect(said(slot, "Blender")).not.toMatch(/\bmeat\b|\bfish\b/);
    }
    expect(said("Produce or Meat (Rare)", "Oven")).toContain("Strange or Plump crop");
    expect(said("Produce or Meat (Stellar)", "Oven")).toContain("Dreamcrown or Radiant Crown crop");
    expect(said("Meat (Rare)", "Cooking Pot")).not.toContain("crop");
  });
});
