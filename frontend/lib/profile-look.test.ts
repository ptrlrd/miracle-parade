import { describe, expect, it } from "vitest";
import { readManifest, type CharacterManifest } from "./character";
import { profileLook, showsCharacter, wornPieceRefs } from "./profile-look";

function piece(slot: string) {
  return { file: `p/${slot}.glb`, name: { eng: slot }, slot, hides: [], attach: null, tints: [] };
}

const manifest = readManifest({
  version: 1,
  body: { file: "body.glb" },
  slots: [
    { id: "hair", label: { eng: "Hair" } },
    { id: "top", label: { eng: "Top" } },
  ],
  pieces: { "10": piece("hair"), "40": piece("top") },
}) as CharacterManifest;

describe("profile character card", () => {
  it("shows only when a clothing reference is listed", () => {
    expect(showsCharacter([])).toBe(false);
    expect(showsCharacter(["furniture.lamp"])).toBe(false);
    expect(showsCharacter(["clothing.40"])).toBe(true);
    expect(wornPieceRefs(["clothing.40", "neighbor.mochi", "clothing.x"])).toEqual(["clothing.40"]);
  });

  it("dresses the saved body look in the listed pieces", () => {
    const body = { pieces: { hair: 10, top: 99 }, skin: "2" };
    expect(profileLook(manifest, body, ["clothing.40"])).toEqual({ pieces: { hair: 10, top: 40 }, skin: "2" });
  });

  it("falls back to the default body", () => {
    expect(profileLook(manifest, null, ["clothing.40"])).toEqual({ pieces: { top: 40 } });
  });

  it("gives no look when no listed piece is in the model", () => {
    expect(profileLook(manifest, null, ["clothing.777"])).toBeNull();
    expect(profileLook(manifest, null, [])).toBeNull();
  });
});
