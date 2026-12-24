import { describe, expect, it } from "vitest";
import { isHeldPiece, type CharacterPiece } from "./character";
import { effectiveIdle, readAnimIndex, resolveAction } from "./character-actions";

function piece(slot: string, attach: string | null, id: number): CharacterPiece {
  return {
    id,
    file: `r/${id}.glb`,
    ref: `clothing.${id}`,
    name: { eng: String(id) },
    slot,
    hides: [],
    attach,
    blocks: [],
    hairVariant: null,
    variants: {},
    gameSlots: [],
    cover: {},
    parts: {},
    recolor: null,
    fit: null,
    starter: false,
  };
}

function action(id: string, group: string, handheld: "hide" | "show") {
  return {
    id,
    group,
    order: 1,
    menu: group !== "idle",
    file: `anim/${id}--0123abcd.glb`,
    loop: true,
    duration: 1.5,
    handheld,
    slots: [],
    official: false,
    names: { eng: id },
  };
}

const INDEX = readAnimIndex({
  version: 2,
  fps: 30,
  idle: "idle",
  handheldIdle: { default: "hold", pieces: {} },
  groups: ["greet"],
  actions: [action("idle", "idle", "show"), action("hold", "idle", "show"), action("wave", "greet", "hide")],
})!;

describe("pieces that sit on a bone", () => {
  it("counts only handheld items as held", () => {
    expect(isHeldPiece(piece("hat", "Bip001 Head", 1))).toBe(false);
    expect(isHeldPiece(piece("eyewear", "Bip001 Head", 2))).toBe(false);
    expect(isHeldPiece(piece("handheld", "Bip001 R Hand", 3))).toBe(true);
    expect(isHeldPiece(piece("top", null, 4))).toBe(false);
  });

  it("keeps the standing idle when a hat is worn instead of switching to the held idle", () => {
    expect(effectiveIdle(INDEX, [piece("hat", "Bip001 Head", 1)])?.id).toBe("idle");
    expect(effectiveIdle(INDEX, [piece("handheld", "Bip001 R Hand", 3)])?.id).toBe("hold");
  });

  it("shows held items by the clip's rule and leaves hats to the scene", () => {
    const worn = [piece("hat", "Bip001 Head", 1)];
    const resolved = resolveAction(INDEX, worn, "wave");
    expect(resolved.handheldVisible).toBe(false);
    expect(worn.filter(isHeldPiece)).toHaveLength(0);
  });
});
