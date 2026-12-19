import { describe, expect, it } from "vitest";
import { knownPicks, readManifest, resolveOutfit, STARTER_PIECE_IDS, withStarter, type CharacterManifest } from "./character";
import { baseOf, createStudioState, reduceStudio } from "./studio-state";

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
    "74": piece("shoes"),
    "75": piece("socks"),
    "76": piece("shoes", { blocks: ["socks"] }),
    "77": piece("shoes", { empty: true }),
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
    expect(look.pieces).toEqual({ hat: 71, top: 60372, bottom: 60386, shoes: 60388, socks: 60387 });
  });

  it("fills only the slot that is empty", () => {
    expect(withStarter(manifest, { pieces: { top: 70 } }).pieces).toEqual({
      top: 70,
      bottom: 60386,
      shoes: 60388,
      socks: 60387,
    });
    expect(withStarter(manifest, { pieces: { bottom: 73 } }).pieces).toEqual({
      bottom: 73,
      top: 60372,
      shoes: 60388,
      socks: 60387,
    });
  });

  it("does not add a top or bottom under a one-piece", () => {
    expect(withStarter(manifest, { pieces: { dress: 72 } }).pieces).toEqual({
      dress: 72,
      shoes: 60388,
      socks: 60387,
    });
  });

  it("leaves a complete look untouched", () => {
    const complete = { pieces: { top: 70, bottom: 73, shoes: 74, socks: 75 } };
    expect(withStarter(manifest, complete)).toEqual(complete);
  });

  it("fills starter shoes and socks under a hat-only look", () => {
    const look = withStarter(manifest, { pieces: { hat: 71 } });
    expect(look.pieces.shoes).toBe(60388);
    expect(look.pieces.socks).toBe(60387);
  });

  it("does not override shoes or socks the player set", () => {
    const look = withStarter(manifest, { pieces: { hat: 71, shoes: 74, socks: 75 } });
    expect(look.pieces.shoes).toBe(74);
    expect(look.pieces.socks).toBe(75);
    expect(withStarter(manifest, { pieces: { hat: 71, shoes: 74 } }).pieces.socks).toBe(60387);
  });

  it("does not add socks under shoes that block them", () => {
    const look = withStarter(manifest, { pieces: { hat: 71, shoes: 76 } });
    expect(look.pieces.shoes).toBe(76);
    expect(look.pieces.socks).toBeUndefined();
  });

  it("keeps a deliberately chosen empty shoes piece", () => {
    const look = withStarter(manifest, { pieces: { hat: 71, shoes: 77 } });
    expect(look.pieces.shoes).toBe(77);
  });

  it("does not add shoes or socks under a one-piece that blocks them", () => {
    const blocking = readManifest({
      body: { file: "body.glb" },
      slots: ["top", "bottom", "socks", "shoes", "dress"].map((id) => ({ id, label: { eng: id } })),
      pieces: {
        "60372": piece("top"),
        "60386": piece("bottom"),
        "60387": piece("socks"),
        "60388": piece("shoes"),
        "90": piece("dress", { blocks: ["top", "bottom", "socks", "shoes"] }),
      },
    }) as CharacterManifest;
    expect(withStarter(blocking, { pieces: { dress: 90 } }).pieces).toEqual({ dress: 90 });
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
  it("opens with no chosen pieces and the starter outfit worn", () => {
    const state = createStudioState(manifest, null, null);
    expect(state.base).toEqual(state.look);
    expect(state.look.pieces).toEqual({});
    expect(state.look.skin).toBe("1");
    const wornIds = resolveOutfit(manifest, state.look).worn.map((entry) => entry.piece.id);
    expect(wornIds).toEqual(expect.arrayContaining([60372, 60386, 60387, 60388]));
    expect(knownPicks(manifest, state.look.pieces)).toEqual({});
    expect(baseOf(manifest, { pieces: { top: 70 } }).look.pieces).toEqual({ top: 70 });
  });

  it("saves only what the player picked", () => {
    const opened = createStudioState(manifest, null, null);
    const next = reduceStudio(manifest, opened, { type: "wear", id: 71 });
    expect(next.look.pieces).toEqual({ hat: 71 });
    const wornIds = resolveOutfit(manifest, next.look).worn.map((entry) => entry.piece.id);
    expect(wornIds).toEqual(expect.arrayContaining([71, 60372, 60386]));
  });
});

describe("starter pieces versus chosen pieces", () => {
  it("wears the starter top after the player takes theirs off, without counting it as chosen", () => {
    const look = { pieces: { hat: 71, bottom: 73 } };
    const wornIds = resolveOutfit(manifest, look).worn.map((entry) => entry.piece.id);
    const chosen = new Set(Object.values(knownPicks(manifest, look.pieces)));
    expect(wornIds).toContain(60372);
    expect(chosen.has(60372)).toBe(false);
    expect([...chosen].sort()).toEqual([71, 73]);
    expect(wornIds.filter((id) => chosen.has(id)).sort()).toEqual([71, 73]);
  });
});
