import { describe, expect, it } from "vitest";
import { readManifest } from "./character";
import {
  APPEARANCE_TABS,
  STUDIO_CATEGORIES,
  categoryOfSlot,
  placeOfSlot,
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
  it("follow the order of the game's Dress Up bar", () => {
    expect(STUDIO_CATEGORIES).toEqual([
      "sets",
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
    expect(slotsOfCategory(manifest, "accessories")).toEqual([
      "hat",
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
});
