import { describe, expect, it } from "vitest";
import { sharedPrefix } from "./name-prefix";

describe("shared name prefix", () => {
  it("lifts a label every name starts with", () => {
    expect(sharedPrefix(["Inspo Card: Fluffy Yeti", "Inspo Card: Fluffy Sled"])).toEqual({
      label: "Inspo Card",
      names: ["Fluffy Yeti", "Fluffy Sled"],
    });
  });

  it("reads full-width colons and spaced French colons", () => {
    expect(sharedPrefix(["クリエイトカード：工作台", "クリエイトカード：椅子"])?.names).toEqual([
      "工作台",
      "椅子",
    ]);
    expect(sharedPrefix(["Carte d'inspi : Établi", "carte d'inspi : Lampe"])?.label).toBe(
      "Carte d'inspi",
    );
  });

  it("leaves mixed, unlabeled or single names alone", () => {
    expect(sharedPrefix(["Inspo Card: Lamp", "Pure Snowflake"])).toBeNull();
    expect(sharedPrefix(["Inspo Card: Lamp", "Blueprint: Lamp"])).toBeNull();
    expect(sharedPrefix(["Inspo Card: Lamp"])).toBeNull();
  });
});
