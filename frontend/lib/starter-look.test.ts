import { describe, expect, it } from "vitest";
import { readManifest, resolveOutfit, STARTER_PIECE_IDS, withStarter, type CharacterManifest } from "./character";
import { baseOf, createStudioState } from "./studio-state";

function piece(slot: string, extra: Record<string, unknown> = {}) {
  return { file: `p/${slot}.glb`, name: { eng: slot }, slot, hides: [], attach: null, ...extra };
}

const manifest = readManifest({
  body: { file: "body.glb" },
  slots: ["hair", "eyes", "dress", "top", "bottom", "socks", "shoes", "hat"].map((id) => ({
    id,
    label: { eng: id },
  })),
  pieces: {
    "60372": piece("top"),
    "60386": piece("bottom"),
    "60387": piece("socks"),
    "60388": piece("shoes"),
    "60536": piece("hair"),
    "60381": piece("eyes"),
    "70": piece("top"),
    "71": piece("hat"),
    "72": piece("dress", { blocks: ["top", "bottom"] }),
    "73": piece("bottom"),
  },
  skins: [
    { id: "1", name: { eng: "One" }, color: `#${"f1c9a5"}` },
    { id: "2", name: { eng: "Two" }, color: `#${"8a5a3c"}` },
  ],
  defaultSkin: "2",
}) as CharacterManifest;

const worn = (look: Parameters<typeof resolveOutfit>[1]) =>
  resolveOutfit(manifest, look).worn.map((entry) => entry.piece.id);

describe("withStarter", () => {
  it("gives the full starter look when nothing is saved", () => {
    const look = withStarter(manifest, null);
    expect(Object.values(look.pieces).sort()).toEqual([...STARTER_PIECE_IDS].sort());
    expect(look.skin).toBe("1");
  });

  it("treats a look with no pieces as unsaved but keeps its colors", () => {
    const look = withStarter(manifest, { pieces: {}, skin: "2" });
    expect(look.pieces.top).toBe(60372);
    expect(look.skin).toBe("2");
  });

  it("fills a missing top and bottom under a hat", () => {
    const look = withStarter(manifest, { pieces: { hat: 71 } });
    expect(look.pieces).toEqual({ hat: 71, top: 60372, bottom: 60386 });
  });

  it("fills only the slot that is empty", () => {
    expect(withStarter(manifest, { pieces: { top: 70 } }).pieces).toEqual({ top: 70, bottom: 60386 });
    expect(withStarter(manifest, { pieces: { bottom: 73 } }).pieces).toEqual({ bottom: 73, top: 60372 });
  });

  it("does not add a top or bottom under a one-piece", () => {
    expect(withStarter(manifest, { pieces: { dress: 72 } }).pieces).toEqual({ dress: 72 });
  });

  it("leaves a complete look untouched", () => {
    const complete = { pieces: { top: 70, bottom: 73 } };
    expect(withStarter(manifest, complete)).toEqual(complete);
  });

  it("ignores unknown ids", () => {
    expect(withStarter(manifest, { pieces: { top: 999 } }).pieces.top).toBe(60372);
  });

  it("skips starter pieces the manifest does not have", () => {
    const sparse = readManifest({
      body: { file: "b.glb" },
      slots: [{ id: "top", label: { eng: "Top" } }],
      pieces: { "60372": piece("top") },
    }) as CharacterManifest;
    expect(withStarter(sparse, null).pieces).toEqual({ top: 60372 });
    expect(withStarter(sparse, null).skin).toBeUndefined();
  });
});

describe("resolveOutfit with the starter fallback", () => {
  it("dresses an empty look", () => {
    expect(worn({ pieces: {} }).sort()).toEqual([...STARTER_PIECE_IDS].sort());
  });

  it("covers the body under a hat-only look", () => {
    expect(worn({ pieces: { hat: 71 } })).toEqual(expect.arrayContaining([71, 60372, 60386]));
  });

  it("keeps what the player set", () => {
    expect(worn({ pieces: { top: 70, bottom: 73 } })).toEqual(expect.arrayContaining([70, 73]));
    expect(worn({ pieces: { top: 70, bottom: 73 } })).not.toContain(60372);
  });
});

describe("studio opening look", () => {
  it("opens on the starter look as the unsaved base", () => {
    const state = createStudioState(manifest, null, null);
    expect(state.base).toEqual(state.look);
    expect(state.look.pieces.top).toBe(60372);
    expect(baseOf(manifest, { pieces: { top: 70 } }).look.pieces).toEqual({ top: 70 });
  });
});
