import { describe, expect, it } from "vitest";
import {
  clothingNumber,
  decodeColors,
  decodeStudioParams,
  fullColors,
  fullSearch,
  lookFromParams,
  sameLook,
  wearRemembering,
  decodeWear,
  encodeWear,
  hiddenMeshes,
  idsFromPicks,
  isOptional,
  isPackedStudioLink,
  knownPicks,
  linkHasUnknownParts,
  lookHref,
  lookSearch,
  mergeLooks,
  packLook,
  unpackLook,
  picksFromIds,
  readLook,
  readManifest,
  resolveOutfit,
  studioHref,
  studioLinkParams,
  takeOff,
  wear,
  wearSet,
  wearsSet,
  type CharacterManifest,
} from "./character";

const SKIN_LIGHT = `#${"f1c9a5"}`;
const SKIN_DEEP = `#${"8a5a3c"}`;

function piece(slot: string, extra: Record<string, unknown> = {}) {
  return { file: `p/${slot}.glb`, name: { eng: slot }, slot, hides: [], attach: null, tints: [], ...extra };
}

const RAW = {
  version: 1,
  body: {
    file: "body.glb",
    segments: { "101": ["scalp"], "201": ["chest", "arms"], "301": ["legs"], "401": ["feet", "face"] },
    always: ["face"],
    skinMaterials: ["skin"],
    pose: [
      { bone: "arm_l", rotation: [0, 0, 0.38, 0.92] },
      { bone: "broken", rotation: [0, 0, 1] },
    ],
  },
  slots: [
    { id: "hair", label: { eng: "Hair", jpn: "髪型" } },
    { id: "eyes", label: { eng: "Eyes" } },
    { id: "hat", label: { eng: "Hat" } },
    { id: "top", label: { eng: "Top" } },
    { id: "bottom", label: { eng: "Bottom" } },
    { id: "dress", label: { eng: "Dress" } },
    { id: "shoes", label: { eng: "Shoes" } },
  ],
  pieces: {
    "10": piece("hair", { hides: ["101"] }),
    "11": piece("hair", { file: "p/11.glb" }),
    "20": piece("eyes"),
    "30": piece("hat", { attach: "head", hairVariant: "p/10_hat.glb" }),
    "31": piece("hat", { hairVariant: { "11": "p/11_cap.glb" } }),
    "40": piece("top", { hides: ["201"] }),
    "41": piece("top"),
    "50": piece("bottom", { hides: ["301"] }),
    "60": piece("dress", { hides: ["201", "301"], blocks: ["top", "bottom"] }),
    "70": piece("shoes", { hides: ["401"] }),
    "80": piece("tail"),
    bad: piece("top"),
    "90": { slot: "top" },
  },
  sets: [
    { slug: "ball", name: { eng: "Ball" }, pieces: [60, 70, 999] },
    { slug: "ghost", name: { eng: "Ghost" }, pieces: [999] },
  ],
  defaults: { hair: 10, eyes: 20, top: 40, bottom: 50, shoes: 999, hat: 40 },
  skins: [
    { id: "1", name: { eng: "Light" }, color: SKIN_LIGHT },
    { id: 2, name: { eng: "Deep" }, color: SKIN_DEEP },
    { id: "3", name: { eng: "Broken" }, color: "peach" },
  ],
  defaultSkin: "1",
};

const manifest = readManifest(RAW) as CharacterManifest;
const wornIds = (look: Parameters<typeof resolveOutfit>[1]) =>
  resolveOutfit(manifest, look).worn.map((entry) => entry.piece.id);

describe("readManifest", () => {
  it("rejects what is not a manifest", () => {
    for (const raw of [null, 4, [], {}, { body: {} }, { body: { file: 3 } }]) {
      expect(readManifest(raw)).toBeNull();
    }
  });

  it("fills in every optional key", () => {
    const bare = readManifest({ body: { file: "body.glb" } });
    expect(bare).toEqual({
      body: { file: "body.glb", segments: {}, always: [], skinMaterials: [], pose: [], handheldPose: [], retarget: null },
      slots: [],
      pieces: {},
      sets: [],
      defaults: {},
      skins: [],
      defaultSkin: null,
      hairColors: [],
      defaultHairColor: null,
      eyeColors: [],
      defaultEyeColor: null,
      poses: [],
    });
    expect(resolveOutfit(bare as CharacterManifest, { pieces: { hair: 10 } })).toEqual({
      worn: [],
      skin: null,
      baseSkin: null,
      pose: [],
    });
  });

  it("keeps only well-formed pieces, sets, defaults, skins and pose steps", () => {
    expect(Object.keys(manifest.pieces)).toEqual(["10", "11", "20", "30", "31", "40", "41", "50", "60", "70", "80"]);
    expect(manifest.sets).toEqual([{ slug: "ball", name: { eng: "Ball" }, pieces: [60, 70] }]);
    expect(manifest.defaults).toEqual({ hair: 10, eyes: 20, top: 40, bottom: 50 });
    expect(manifest.skins.map((skin) => skin.id)).toEqual(["1", "2"]);
    expect(manifest.body.pose).toEqual([{ bone: "arm_l", rotation: [0, 0, 0.38, 0.92] }]);
  });

  it("adds a slot for pieces whose slot is not listed and marks the body look", () => {
    expect(manifest.slots.map((slot) => slot.id)).toEqual([
      "hair", "eyes", "hat", "top", "bottom", "dress", "shoes", "tail",
    ]);
    expect(manifest.slots.filter((slot) => slot.bodyLook).map((slot) => slot.id)).toEqual(["hair", "eyes"]);
    expect(manifest.slots.at(-1)?.label).toEqual({ eng: "Tail" });
    const flagged = readManifest({ body: { file: "b.glb" }, slots: [{ id: "brand", body: true }] });
    expect(flagged?.slots[0].bodyLook).toBe(true);
  });
});

describe("resolveOutfit", () => {
  it("fills empty slots from the defaults", () => {
    expect(wornIds({ pieces: {} })).toEqual([10, 20, 40, 50]);
    expect(wornIds({ pieces: { hair: 11, shoes: 70 } })).toEqual([11, 20, 40, 50, 70]);
  });

  it("ignores unknown slots, unknown ids and pieces in the wrong slot", () => {
    expect(wornIds({ pieces: { wings: 5, hair: 999, top: 50 } })).toEqual([10, 20, 40, 50]);
  });

  it("lets a blocking piece empty the slots it occupies, defaults included", () => {
    expect(wornIds({ pieces: { dress: 60 } })).toEqual([10, 20, 60]);
    expect(wornIds({ pieces: { dress: 60, top: 41, bottom: 50 } })).toEqual([10, 20, 60]);
  });

  it("swaps the hair file when a worn piece names a hair variant", () => {
    const files = (pieces: Record<string, number>) =>
      Object.fromEntries(
        resolveOutfit(manifest, { pieces }).worn.map((entry) => [entry.piece.slot, entry.file]),
      );
    expect(files({}).hair).toBe("p/hair.glb");
    expect(files({ hat: 30 }).hair).toBe("p/10_hat.glb");
    expect(files({ hat: 31 }).hair).toBe("p/hair.glb");
    expect(files({ hat: 31, hair: 11 }).hair).toBe("p/11_cap.glb");
  });

  it("picks the chosen skin and falls back to the default one", () => {
    expect(resolveOutfit(manifest, { pieces: {} }).skin?.id).toBe("1");
    expect(resolveOutfit(manifest, { pieces: {}, skin: "2" }).skin?.color).toBe(SKIN_DEEP);
    expect(resolveOutfit(manifest, { pieces: {}, skin: "nope" }).skin?.id).toBe("1");
  });

  it("hides the body meshes of every hidden segment except the ones always shown", () => {
    const worn = resolveOutfit(manifest, { pieces: { dress: 60, shoes: 70 } }).worn;
    expect([...hiddenMeshes(manifest, worn.map((entry) => entry.piece))].sort()).toEqual([
      "arms", "chest", "feet", "legs", "scalp",
    ]);
  });
});

describe("the game's own dressing rules", () => {
  const game = readManifest({
    body: {
      file: "body.glb",
      pose: [{ bone: "arm", rotation: [0, 0, 0, 1] }],
      handheldPose: [{ bone: "arm", rotation: [0, 1, 0, 0] }],
    },
    slots: [{ id: "hair" }, { id: "hat" }, { id: "top" }, { id: "bottom" }, { id: "eyewear" }, { id: "handheld" }],
    pieces: {
      "1": piece("hair", { variants: { cap: "p/1.cap.glb" } }),
      "2": piece("hat", { hairVariant: "cap", gameSlots: [17] }),
      "3": piece("hat", { hairVariant: "helmet", gameSlots: [17, 20] }),
      "4": piece("eyewear", { gameSlots: [20] }),
      "5": piece("top", { cover: { "302": 25 }, parts: { hem: "302", collar: "206" } }),
      "6": piece("bottom", { cover: { "302": 12 }, parts: { waist: "302", legs: "303" } }),
      "7": piece("handheld", { attach: "hand" }),
    },
    defaults: { hair: 1 },
  }) as CharacterManifest;
  const outfit = (ids: number[]) => resolveOutfit(game, { pieces: picksFromIds(game, ids) });

  it("uses the hair's own variant for the tag a hat names", () => {
    expect(outfit([2]).worn[0].file).toBe("p/1.cap.glb");
    expect(outfit([3]).worn[0].file).toBe("p/hair.glb");
  });

  it("lets only one piece hold a game slot", () => {
    expect(picksFromIds(game, [4, 2])).toEqual({ eyewear: 4, hat: 2 });
    expect(picksFromIds(game, [4, 3])).toEqual({ hat: 3 });
    expect(picksFromIds(game, [3, 4])).toEqual({ eyewear: 4 });
  });

  it("hides the parts of a piece that another piece covers", () => {
    const parts = Object.fromEntries(outfit([5, 6]).worn.map((entry) => [entry.piece.slot, entry.hiddenParts]));
    expect(parts.top).toEqual([]);
    expect(parts.bottom).toEqual(["waist"]);
    expect(outfit([6]).worn.find((entry) => entry.piece.slot === "bottom")?.hiddenParts).toEqual([]);
  });

  it("holds the arm out when something is in the hand", () => {
    expect(outfit([5]).pose).toEqual(game.body.pose);
    expect(outfit([7]).pose).toEqual(game.body.handheldPose);
  });
});

describe("hair and eye colors", () => {
  const dyed = readManifest({
    body: { file: "body.glb" },
    slots: [{ id: "hair" }, { id: "eyes" }, { id: "eyebrows" }, { id: "hat" }],
    pieces: {
      "1": piece("hair", { recolor: { material: "hair_mat", by: "hair" }, variants: { cap: "p/1.cap.glb" } }),
      "2": piece("eyes", { recolor: { material: "eye_mat", by: "eyes" } }),
      "3": piece("eyebrows", { recolor: { material: "brow_mat", by: "hair" } }),
      "4": piece("hat", { hairVariant: "cap", recolor: { material: "x", by: "hat" } }),
    },
    defaults: { hair: 1, eyes: 2, eyebrows: 3 },
    hairColors: [{ id: "1", name: { eng: "Black" }, color: SKIN_DEEP }, { id: 6, color: SKIN_LIGHT }],
    eyeColors: [{ id: "12", name: { eng: "Amber" }, color: SKIN_LIGHT }],
    defaultHairColor: null,
    defaultEyeColor: null,
  }) as CharacterManifest;
  const swaps = (look: Parameters<typeof resolveOutfit>[1]) =>
    resolveOutfit(dyed, look).worn.map((entry) => entry.swap?.file ?? null);

  it("keeps each piece's own texture by default", () => {
    expect(swaps({ pieces: {} })).toEqual([null, null, null]);
    expect(swaps({ pieces: {}, hair_color: "nope", eye_color: "0" })).toEqual([null, null, null]);
  });

  it("names the swap texture of every piece the color applies to", () => {
    expect(swaps({ pieces: {}, hair_color: "6", eye_color: "12" })).toEqual([
      "p/t/1.h6.webp",
      "p/t/2.e12.webp",
      "p/t/3.h6.webp",
    ]);
    expect(resolveOutfit(dyed, { pieces: {}, hair_color: "1" }).worn[0].swap).toEqual({
      material: "hair_mat",
      file: "p/t/1.h1.webp",
    });
  });

  it("uses the base hair's texture under a hat and ignores unknown recolor kinds", () => {
    const worn = resolveOutfit(dyed, { pieces: { hat: 4 }, hair_color: "1" }).worn;
    expect(worn[0].file).toBe("p/1.cap.glb");
    expect(worn[0].swap?.file).toBe("p/t/1.h1.webp");
    expect(worn.at(-1)?.swap).toBeNull();
  });

  it("reports the default skin so tones can be set against it", () => {
    const outfit = resolveOutfit(manifest, { pieces: {}, skin: "2" });
    expect(outfit.skin?.id).toBe("2");
    expect(outfit.baseSkin?.id).toBe("1");
  });
});

describe("changing an outfit", () => {
  it("puts a piece on in its slot", () => {
    expect(wear(manifest, { top: 40 }, 41)).toEqual({ top: 41 });
    expect(wear(manifest, { top: 40 }, 999)).toEqual({ top: 40 });
  });

  it("takes off what a dress blocks, and the dress when a blocked slot is filled", () => {
    expect(wear(manifest, { top: 41, bottom: 50, shoes: 70 }, 60)).toEqual({ shoes: 70, dress: 60 });
    expect(wear(manifest, { dress: 60, shoes: 70 }, 41)).toEqual({ shoes: 70, top: 41 });
  });

  it("takes a slot off", () => {
    expect(takeOff({ top: 41, shoes: 70 }, "top")).toEqual({ shoes: 70 });
  });

  it("drops what the manifest does not know", () => {
    expect(knownPicks(manifest, { hair: 11, top: 50, wings: 3, dress: 60, bottom: 50 })).toEqual({
      hair: 11,
      dress: 60,
    });
  });

  it("dresses in a whole set and keeps the body look", () => {
    const set = manifest.sets[0];
    const next = wearSet(manifest, { hair: 11, top: 41, hat: 30 }, set);
    expect(next).toEqual({ hair: 11, dress: 60, shoes: 70 });
    expect(wearsSet(next, set)).toBe(true);
    expect(wearsSet({ dress: 60 }, set)).toBe(false);
  });

  it("layers picks over a saved character", () => {
    const saved = { pieces: { hair: 11, top: 41 }, skin: "2" };
    expect(mergeLooks(manifest, saved, { dress: 60 })).toEqual({
      pieces: { hair: 11, dress: 60 },
      skin: "2",
    });
    expect(mergeLooks(manifest, null, { shoes: 70 })).toEqual({ pieces: { shoes: 70 } });
    expect(mergeLooks(manifest, { ...saved, hair_color: "3" }, {}, { skin: "1", eye_color: "4" })).toEqual({
      pieces: { hair: 11, top: 41 },
      skin: "1",
      hair_color: "3",
      eye_color: "4",
    });
  });

  it("knows which slots may be left empty", () => {
    expect(isOptional(manifest, "hair")).toBe(false);
    expect(isOptional(manifest, "hat")).toBe(true);
  });
});

describe("the outfit in the address", () => {
  it("round-trips piece ids", () => {
    const picks = { shoes: 70, hair: 11, dress: 60 };
    const text = encodeWear(idsFromPicks(manifest, picks));
    expect(text).toBe("11.60.70");
    expect(picksFromIds(manifest, decodeWear(text))).toEqual(picks);
  });

  it("reads untidy input without failing", () => {
    expect(decodeWear(null)).toEqual([]);
    expect(decodeWear("")).toEqual([]);
    expect(decodeWear("60,70-70.abc.0.-5.1e9")).toEqual([60, 70, 5, 1, 9]);
    expect(decodeWear("9".repeat(30))).toEqual([]);
    expect(decodeWear(Array.from({ length: 80 }, (_, at) => at + 1).join("."))).toHaveLength(32);
  });

  it("lets the later piece win a slot and a top undo a dress", () => {
    expect(picksFromIds(manifest, [40, 41])).toEqual({ top: 41 });
    expect(picksFromIds(manifest, [60, 41, 999])).toEqual({ top: 41 });
  });

  it("links into the studio", () => {
    expect(studioHref([60, 70])).toBe("/tools/outfit-studio?wear=60.70");
    expect(studioHref([])).toBe("/tools/outfit-studio");
    expect(studioHref([60], { skin: "3", hair_color: "6", eye_color: "0" })).toBe(
      "/tools/outfit-studio?wear=60&skin=3&hair=6&eye=0",
    );
    expect(decodeColors("?wear=60&skin=3&hair=6&eye=0")).toEqual({ skin: "3", hair_color: "6", eye_color: "0" });
    expect(decodeColors("?skin=a%20b&hair=" + "x".repeat(30))).toEqual({});
    expect(clothingNumber("clothing.60205")).toBe(60205);
    expect(clothingNumber("furniture.2578")).toBeNull();
    expect(clothingNumber(undefined)).toBeNull();
  });
});

describe("checking a shared link", () => {
  it("accepts a link made from known pieces, colors and a pose", () => {
    expect(linkHasUnknownParts(manifest, "?wear=11.60&pose=wave&full=1")).toBe(false);
    expect(linkHasUnknownParts(manifest, "")).toBe(false);
    expect(linkHasUnknownParts(manifest, "?")).toBe(false);
    expect(linkHasUnknownParts(manifest, "?from=account")).toBe(false);
    expect(isPackedStudioLink("")).toBe(false);
    expect(isPackedStudioLink("?")).toBe(false);
    expect(isPackedStudioLink("?from=account")).toBe(false);
    expect(studioLinkParams(manifest, "").present).toBe(false);
    expect(studioLinkParams(manifest, "?")).toEqual(studioLinkParams(manifest, ""));
    expect(studioLinkParams(manifest, "?from=account")).toEqual(studioLinkParams(manifest, ""));
    expect(linkHasUnknownParts(manifest, "?eye=0")).toBe(false);
    expect(linkHasUnknownParts(manifest, "?wear=11.60&from=creator%3Apeter_1")).toBe(false);
    expect(linkHasUnknownParts(manifest, "?from=set%3Asweet-dreams")).toBe(false);
    expect(linkHasUnknownParts(manifest, "?wear=11.60&from=anything-at-all")).toBe(false);
  });

  it("notices pieces, colors and poses the studio does not know", () => {
    expect(linkHasUnknownParts(manifest, "?wear=99999999")).toBe(true);
    expect(linkHasUnknownParts(manifest, "?wear=abc")).toBe(true);
    expect(linkHasUnknownParts(manifest, "?skin=nope")).toBe(true);
    expect(linkHasUnknownParts(manifest, "?pose=Not%20A%20Pose")).toBe(true);
    expect(linkHasUnknownParts(manifest, "?wear=99999999&from=creator%3Apeter_1")).toBe(true);
  });
});

describe("checking a packed link", () => {
  const empty = { ids: [], colors: {}, pose: null, full: false, present: false };

  it("packs what the studio would wear, in any order, into one link", () => {
    const search = lookSearch(manifest, [60, 11], { skin: "2", hair_color: "0" }, { pose: "wave", full: true });
    expect(search).toMatch(/^\?l=[\w-]+$/);
    expect(lookSearch(manifest, [11, 60], { skin: "2", hair_color: "0" }, { pose: "wave", full: true })).toBe(search);
    expect(lookSearch(manifest, [41, 60, 11], { skin: "2", hair_color: "0" }, { pose: "wave", full: true })).toBe(search);
    expect(lookSearch(manifest, [999])).toBe("");
    expect(lookHref(manifest, [60])).toBe(`/tools/outfit-studio${lookSearch(manifest, [60])}`);
    expect(linkHasUnknownParts(manifest, search)).toBe(false);
    expect(studioLinkParams(manifest, search)).toEqual({
      ids: [11, 60],
      colors: { skin: "2", hair_color: "0" },
      pose: "wave",
      full: true,
      present: true,
    });
  });

  it("opens nothing when a packed link holds an unknown piece, an unknown color or clashing pieces", () => {
    const packed = (ids: number[], colors = {}) => `?l=${packLook({ ids, colors, pose: null, full: true })}`;
    for (const search of [packed([60, 99999999]), packed([60], { skin: "nope" }), packed([40, 60]), packed([40, 41]), "?l=broken"]) {
      expect(linkHasUnknownParts(manifest, search)).toBe(true);
      expect(studioLinkParams(manifest, search)).toEqual(empty);
    }
  });

  it("keeps the old forgiving reading for old links", () => {
    expect(studioLinkParams(manifest, "?wear=60.99999999&full=1")).toEqual({
      ids: [60],
      colors: {},
      pose: null,
      full: true,
      present: true,
    });
    expect(linkHasUnknownParts(manifest, "?wear=60.99999999&full=1")).toBe(true);
    expect(studioLinkParams(manifest, "?wear=40.41&full=1").ids).toEqual([40, 41]);
  });
});

describe("readLook", () => {
  it("keeps valid slots, ids and skin", () => {
    expect(readLook({ pieces: { hair: 60205, Eyes: 3, top: -1, face: "12", x: 1.5 }, skin: "2" })).toEqual({
      pieces: { hair: 60205, face: 12 },
      skin: "2",
    });
    expect(readLook({ hair_color: "6", eye_color: 4, skin: "<b>" })).toEqual({ pieces: {}, hair_color: "6" });
  });

  it("treats an empty look as none", () => {
    for (const raw of [null, "x", {}, { pieces: {} }, { pieces: { hair: 0 }, skin: "" }]) {
      expect(readLook(raw)).toBeNull();
    }
  });
});

describe("the studio address with pose and full looks", () => {
  it("adds a pose and the full flag only when asked", () => {
    expect(studioHref([60], {}, { pose: "wave" })).toBe("/tools/outfit-studio?wear=60&pose=wave");
    expect(studioHref([60], {}, { pose: "Bad Pose!" })).toBe("/tools/outfit-studio?wear=60");
    expect(studioHref([], {}, { full: true })).toBe("/tools/outfit-studio?full=1");
  });

  it("decodes every parameter and drops a malformed pose", () => {
    expect(decodeStudioParams("?wear=60.70&skin=2&pose=dance-1&full=1")).toEqual({
      ids: [60, 70],
      colors: { skin: "2" },
      pose: "dance-1",
      full: true,
      present: true,
    });
    expect(decodeStudioParams("?pose=..%2F..&full=yes")).toEqual({
      ids: [],
      colors: {},
      pose: null,
      full: false,
      present: false,
    });
  });

  it("applies a full look over the defaults only and a legacy one over the base", () => {
    const saved = { pieces: { hair: 11, shoes: 70 }, skin: "2" };
    const full = lookFromParams(manifest, saved, { ids: [41], colors: {}, full: true });
    expect(full).toEqual({ pieces: { top: 41 } });
    const legacy = lookFromParams(manifest, saved, { ids: [41], colors: {}, full: false });
    expect(legacy).toEqual({ pieces: { hair: 11, shoes: 70, top: 41 }, skin: "2" });
  });

  it("round-trips a complete look and leaves out default colors", () => {
    const look = { pieces: { hair: 11, dress: 60 }, skin: "1", hair_color: "0" };
    const search = fullSearch(manifest, look, "wave");
    expect(search).toMatch(/^\?l=[\w-]+$/);
    const params = decodeStudioParams(search);
    expect(params).toMatchObject({ ids: [11, 60], pose: "wave", full: true, present: true });
    const back = lookFromParams(manifest, { pieces: { shoes: 70 }, skin: "2" }, params);
    expect(sameLook(manifest, back, look)).toBe(true);
    expect(fullColors(manifest, { pieces: {}, skin: "2" })).toEqual({ skin: "2" });
  });

  it("compares looks by what is worn and the colors in effect", () => {
    expect(sameLook(manifest, { pieces: { top: 40 } }, { pieces: { top: 40 }, skin: "1" })).toBe(true);
    expect(sameLook(manifest, { pieces: { top: 40 } }, { pieces: { top: 41 } })).toBe(false);
    expect(sameLook(manifest, { pieces: {} }, { pieces: {}, skin: "2" })).toBe(false);
    expect(sameLook(manifest, null, null)).toBe(true);
    expect(sameLook(manifest, null, { pieces: {} })).toBe(false);
  });
});

describe("wearRemembering", () => {
  it("brings back the bottom a dress displaced when a top replaces the dress", () => {
    const dressed = wearRemembering(manifest, { top: 41, bottom: 50 }, 60, {});
    expect(dressed.picks).toEqual({ dress: 60 });
    expect(dressed.displaced).toEqual({ top: 41, bottom: 50 });
    const topped = wearRemembering(manifest, dressed.picks, 40, dressed.displaced);
    expect(topped.picks).toEqual({ top: 40, bottom: 50 });
    expect(topped.displaced).toEqual({ dress: 60 });
  });

  it("leaves the other half empty when nothing was displaced", () => {
    const topped = wearRemembering(manifest, { dress: 60 }, 41, {});
    expect(topped.picks).toEqual({ top: 41 });
    expect(topped.displaced).toEqual({ dress: 60 });
  });

  it("keeps the usual rules for unknown pieces and plain swaps", () => {
    expect(wearRemembering(manifest, { top: 40 }, 999, {})).toEqual({ picks: { top: 40 }, displaced: {} });
    expect(wearRemembering(manifest, { top: 40 }, 41, { top: 40 })).toEqual({
      picks: { top: 41 },
      displaced: {},
    });
  });
});

describe("a link made before the tabs followed the game", () => {
  it("still decodes to the same look", () => {
    expect(unpackLook("AR8ECRQclQkGqgQABHdhdmXgJg")).toEqual({
      ids: [10, 31, 60, 1234],
      colors: { skin: "3", hair_color: "277", eye_color: "0" },
      pose: "wave",
      full: true,
    });
  });
});
