import { describe, expect, it } from "vitest";
import { readManifest } from "./character";
import {
  APPEARANCE_TABS,
  STUDIO_CATEGORIES,
  categoryOfSlot,
  placeOfSlot,
  placeOrSets,
  slotsOfCategory,
} from "./studio-categories";

const GAME_SLOTS = [
  "hair",
  "eyes",
  "eyebrows",
  "dress",
  "top",
  "bottom",
  "socks",
  "shoes",
  "hat",
  "eyewear",
  "mouth",
  "earrings",
  "gloves",
  "back",
  "handheld",
];

const manifest = readManifest({
  body: { file: "body.glb" },
  slots: [
    ...GAME_SLOTS.map((id) => ({ id, label: { eng: id } })),
    { id: "cape", label: { eng: "Cape" } },
    { id: "blush", label: { eng: "Blush" }, body: true },
  ],
  pieces: {},
})!;

describe("studio categories", () => {
  it("follow the order of the game's Dress Up bar, with headwear right after the sets", () => {
    expect(STUDIO_CATEGORIES).toEqual([
      "sets",
      "headwear",
      "dress",
      "top",
      "bottom",
      "socks",
      "shoes",
      "accessories",
      "appearance",
    ]);
    expect(APPEARANCE_TABS).toEqual(["hair", "eyes", "eyebrows", "skin"]);
  });

  it("gives every wearable slot exactly one category", () => {
    const seen = STUDIO_CATEGORIES.flatMap((category) =>
      slotsOfCategory(manifest, category),
    );
    const wearable = GAME_SLOTS.filter(
      (id) => !["hair", "eyes", "eyebrows"].includes(id),
    ).concat("cape");
    expect([...seen].sort()).toEqual([...wearable].sort());
    expect(new Set(seen).size).toBe(seen.length);
  });

  it("groups the extra slots under accessories, in manifest order", () => {
    expect(slotsOfCategory(manifest, "headwear")).toEqual(["hat"]);
    expect(placeOfSlot(manifest, "hat")).toEqual({ category: "headwear", slot: "hat" });
    expect(slotsOfCategory(manifest, "accessories")).toEqual([
      "eyewear",
      "mouth",
      "earrings",
      "gloves",
      "back",
      "handheld",
      "cape",
    ]);
    expect(slotsOfCategory(manifest, "shoes")).toEqual(["shoes"]);
    expect(slotsOfCategory(manifest, "sets")).toEqual([]);
  });

  it("sends the look slots to appearance and ignores unknown body slots", () => {
    expect(categoryOfSlot("hair", true)).toBe("appearance");
    expect(categoryOfSlot("eyebrows", true)).toBe("appearance");
    expect(categoryOfSlot("blush", true)).toBeNull();
    expect(manifest.slots.find((slot) => slot.id === "blush")?.bodyLook).toBe(true);
    expect(placeOfSlot(manifest, "gloves")).toEqual({
      category: "accessories",
      slot: "gloves",
    });
    expect(placeOfSlot(manifest, "dress")).toEqual({
      category: "dress",
      slot: "dress",
    });
    expect(placeOfSlot(manifest, "blush")).toBeNull();
  });

  it("sends hair and eyes to the matching appearance tab", () => {
    expect(placeOfSlot(manifest, "hair")).toEqual({ category: "appearance", slot: "hair", sub: "hair" });
    expect(placeOfSlot(manifest, "eyebrows")).toEqual({ category: "appearance", slot: "eyebrows", sub: "eyebrows" });
  });

  it("maps old ids to their tabs and refuses ids the manifest does not know", () => {
    expect(placeOfSlot(manifest, "hair_color")).toEqual({ category: "appearance", slot: "hair", sub: "hair" });
    expect(placeOfSlot(manifest, "eye_color")).toEqual({ category: "appearance", slot: "eyes", sub: "eyes" });
    expect(placeOfSlot(manifest, "outfits")).toEqual({ category: "sets", slot: "" });
    for (const stale of ["clothing", "starlit-set", "", "toString", "constructor"]) {
      expect(placeOfSlot(manifest, stale)).toBeNull();
    }
  });

  it("falls back to the outfit sets tab when there is no place", () => {
    expect(placeOrSets(manifest, "clothing")).toEqual({ category: "sets", slot: "" });
    expect(placeOrSets(manifest, "blush")).toEqual({ category: "sets", slot: "" });
    expect(placeOrSets(manifest, "shoes")).toEqual({ category: "shoes", slot: "shoes" });
  });
});
