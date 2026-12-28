import { describe, expect, it } from "vitest";
import {
  decodeStudioParams,
  fullSearch,
  idsFromPicks,
  knownPicks,
  linkHasUnknownParts,
  lookFromParams,
  lookHref,
  lookSearch,
  packLook,
  readManifest,
  resolveOutfit,
  studioHref,
  studioLinkParams,
  wear,
  type CharacterManifest,
} from "./character";
import { dressCharacterBySlug, readWho, withWho } from "./dress-characters";
import { COVERING_SLOTS, dressVerdict, mustBeLoaded, refusalOutcome } from "./dressed";
import { CHARACTER_LOOKS_PREFIX, SAVED_LOOKS_KEY, savedLooksKeyFor } from "./saved-looks";
import { STUDIO_CATEGORIES, visibleCategories } from "./studio-categories";
import { studioPolicy } from "./studio-policy";
import { DRESS_CHARACTERS } from "./dress-characters";

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

function raw(slot: string, extra: Record<string, unknown> = {}) {
  return { file: `p/${slot}.glb`, name: { eng: slot }, slot, hides: [], attach: null, ...extra };
}

function slots(...ids: string[]) {
  return ids.map((id) => ({ id, label: { eng: id } }));
}

const MEDIUM = readManifest({
  body: { file: "b/11.glb", segments: { "201": ["chest"], "301": ["legs"] }, always: [] },
  slots: slots("dress", "top", "bottom", "shoes", "hat", "eyewear", "handheld"),
  pieces: {
    "900001": raw("top", { starter: true, file: "p/medium/900001.glb" }),
    "900002": raw("bottom", { starter: true, file: "p/medium/900002.glb" }),
    "900003": raw("shoes", { starter: true, file: "p/medium/900003.glb" }),
    "100": raw("dress", { blocks: ["top", "bottom"] }),
    "101": raw("top"),
    "102": raw("bottom"),
    "103": raw("shoes"),
    "104": raw("hat", { attach: "Bip001 Head", fit: IDENTITY }),
    "105": raw("handheld", { attach: "Bip001 R Hand" }),
  },
  defaults: { top: 900001, bottom: 900002, shoes: 900003 },
  sets: [],
  skins: [],
  hairColors: [],
  eyeColors: [],
}) as CharacterManifest;

const BIG = readManifest({
  body: { file: "b/1007.glb" },
  slots: slots("top", "hat"),
  pieces: {
    "900010": raw("top", { starter: true }),
    "200": raw("top"),
    "201": raw("hat", { attach: "Bip001 Head" }),
  },
  defaults: { top: 900010 },
}) as CharacterManifest;

const PLAYER = readManifest({
  body: { file: "body.glb" },
  slots: slots("hair", "eyes", "dress", "top", "bottom", "socks", "shoes", "hat"),
  pieces: {
    "10": raw("hair"),
    "20": raw("eyes"),
    "30": raw("dress", { blocks: ["top", "bottom"] }),
    "40": raw("top"),
    "50": raw("bottom"),
    "55": raw("socks"),
    "60": raw("shoes"),
    "70": raw("hat"),
  },
  sets: [{ slug: "starter", name: { eng: "Starter" }, pieces: [40, 50] }],
  skins: [{ id: "1", name: { eng: "Light" }, color: "#f1c9a5" }],
  hairColors: [{ id: "h1", name: { eng: "Brown" }, color: "#553311" }],
  eyeColors: [{ id: "e1", name: { eng: "Green" }, color: "#228833" }],
}) as CharacterManifest;

describe("the fit matrix", () => {
  it("keeps a valid sixteen-number matrix", () => {
    expect(MEDIUM.pieces["104"].fit).toEqual(IDENTITY);
  });

  it("drops a matrix of the wrong length or with a value that is not a finite number", () => {
    const bad = (fit: unknown) =>
      readManifest({ body: { file: "b.glb" }, pieces: { "1": raw("hat", { attach: "Bip001 Head", fit }) } })!.pieces["1"]
        .fit;
    expect(bad(IDENTITY.slice(0, 15))).toBeNull();
    expect(bad([...IDENTITY, 0])).toBeNull();
    expect(bad([...IDENTITY.slice(0, 15), "1"])).toBeNull();
    expect(bad([...IDENTITY.slice(0, 15), null])).toBeNull();
    expect(bad("1,0,0,0")).toBeNull();
    expect(bad({ length: 16 })).toBeNull();
  });

  it("leaves a piece without a matrix as it was", () => {
    expect(MEDIUM.pieces["105"].fit).toBeNull();
    expect(PLAYER.pieces["40"].fit).toBeNull();
    expect(PLAYER.pieces["40"].starter).toBe(false);
  });
});

describe("starter pieces", () => {
  it("are read from the manifest and used as the empty-slot fallback", () => {
    expect(MEDIUM.pieces["900001"].starter).toBe(true);
    const outfit = resolveOutfit(MEDIUM, { pieces: {} });
    expect(outfit.worn.map((entry) => entry.piece.id)).toEqual([900001, 900002, 900003]);
  });

  it("are never accepted as a pick, so they cannot reach a link", () => {
    expect(knownPicks(MEDIUM, { top: 900001, shoes: 103 })).toEqual({ shoes: 103 });
    expect(wear(MEDIUM, {}, 900001)).toEqual({});
    expect(idsFromPicks(MEDIUM, { top: 900001, bottom: 900002 })).toEqual([]);
    expect(lookSearch(MEDIUM, [900001, 900002, 900003])).toBe("");
  });

  it("make a shared link that names one count as a link with an unknown part", () => {
    expect(linkHasUnknownParts(MEDIUM, "?wear=900001")).toBe(true);
    expect(linkHasUnknownParts(MEDIUM, `?l=${packLook({ ids: [900001], colors: {}, pose: null, full: true })}`)).toBe(true);
    expect(studioLinkParams(MEDIUM, "?wear=900001.101").ids).toEqual([101]);
    expect(linkHasUnknownParts(MEDIUM, "?wear=101.103")).toBe(false);
  });

  it("fall back again when a chosen piece takes a slot off", () => {
    const dressed = resolveOutfit(MEDIUM, { pieces: { dress: 100 } });
    expect(dressed.worn.map((entry) => entry.piece.id)).toEqual([100, 900003]);
    const back = resolveOutfit(MEDIUM, { pieces: { top: 101 } });
    expect(back.worn.map((entry) => entry.piece.id)).toEqual([101, 900002, 900003]);
  });
});

describe("wardrobe categories", () => {
  it("show every category for the player", () => {
    const player = { appearance: true, hideEmpty: false };
    expect(visibleCategories(PLAYER, player)).toEqual([...STUDIO_CATEGORIES]);
    expect(visibleCategories(MEDIUM, player)).toEqual([...STUDIO_CATEGORIES]);
  });

  it("hide what a character has nothing for, and always hide appearance", () => {
    const character = { appearance: false, hideEmpty: true };
    expect(visibleCategories(MEDIUM, character)).toEqual(["dress", "top", "bottom", "shoes", "accessories"]);
  });

  it("drop the bottom and shoes tabs on a body that has no such pieces", () => {
    const character = { appearance: false, hideEmpty: true };
    expect(visibleCategories(BIG, character)).toEqual(["top", "accessories"]);
  });

  it("do not count a starter piece as something to show", () => {
    const onlyStarters = readManifest({
      body: { file: "b.glb" },
      slots: slots("top", "socks"),
      pieces: { "1": raw("top"), "2": raw("socks", { starter: true }) },
      defaults: { socks: 2 },
    })!;
    expect(visibleCategories(onlyStarters, { appearance: false, hideEmpty: true })).toEqual(["top"]);
  });

  it("start on the first visible category when a character has no sets", () => {
    const character = { appearance: false, hideEmpty: true };
    expect(visibleCategories(MEDIUM, character)[0]).toBe("dress");
    expect(visibleCategories(BIG, character)[0]).toBe("top");
    expect(visibleCategories(PLAYER, { appearance: true, hideEmpty: false })[0]).toBe("sets");
  });

  it("show the sets tab only when the manifest has sets", () => {
    const character = { appearance: false, hideEmpty: true };
    expect(visibleCategories(PLAYER, character)).toContain("sets");
    expect(visibleCategories(MEDIUM, character)).not.toContain("sets");
  });
});

describe("share links in character mode", () => {
  it("carry the character in front of the look and decode back to the same pieces", () => {
    const look = { pieces: { top: 101, shoes: 103 } };
    const search = withWho("manna", fullSearch(MEDIUM, look, null));
    expect(search.startsWith("?who=manna&l=")).toBe(true);
    const who = readWho(search, DRESS_CHARACTERS);
    expect(who).toEqual({ kind: "character", character: dressCharacterBySlug("manna") });
    const params = studioLinkParams(MEDIUM, search);
    expect(params.ids).toEqual([101, 103]);
    expect(lookFromParams(MEDIUM, null, params).pieces).toEqual({ top: 101, shoes: 103 });
    expect(linkHasUnknownParts(MEDIUM, search)).toBe(false);
  });

  it("carry the character in front of legacy parameters too", () => {
    const search = withWho("mors", "?wear=101.103");
    expect(search).toBe("?who=mors&wear=101.103");
    expect(studioLinkParams(MEDIUM, search).ids).toEqual([101, 103]);
  });

  it("send a link for another body's pieces back as an unknown link", () => {
    const search = withWho("mobai", fullSearch(MEDIUM, { pieces: { shoes: 103 } }, null));
    expect(linkHasUnknownParts(BIG, search)).toBe(true);
    expect(studioLinkParams(BIG, search).ids).toEqual([]);
  });
});

describe("links without a character", () => {
  it("decode as before", () => {
    expect(decodeStudioParams("?wear=40.50&skin=1&hair=h1&eye=e1&pose=wave&full=1")).toEqual({
      ids: [40, 50],
      colors: { skin: "1", hair_color: "h1", eye_color: "e1" },
      pose: "wave",
      full: true,
      present: true,
    });
    expect(decodeStudioParams("?wear=40")).toMatchObject({ ids: [40], full: false, pose: null });
    expect(studioLinkParams(PLAYER, "?wear=40.50&hair=h1")).toMatchObject({ ids: [40, 50], colors: { hair_color: "h1" } });
    expect(linkHasUnknownParts(PLAYER, "?wear=40.50&skin=1&hair=h1&eye=e1&pose=wave")).toBe(false);
  });

  it("round trip through a packed link with colors, pose and the full flag", () => {
    const search = lookSearch(PLAYER, [40, 50], { skin: "1", hair_color: "h1", eye_color: "e1" }, { pose: "wave", full: true });
    expect(search.startsWith("?l=")).toBe(true);
    expect(search).not.toContain("who");
    expect(decodeStudioParams(search)).toEqual({
      ids: [40, 50],
      colors: { skin: "1", hair_color: "h1", eye_color: "e1" },
      pose: "wave",
      full: true,
      present: true,
    });
  });

  it("keep the helpers the other pages use free of any character", () => {
    expect(lookHref(PLAYER, [40, 50])).toMatch(/^\/tools\/outfit-studio\?l=[\w-]+$/);
    expect(studioHref([40, 50])).toBe("/tools/outfit-studio?wear=40.50");
    expect(studioHref([])).toBe("/tools/outfit-studio");
    expect(withWho(null, lookSearch(PLAYER, [40, 50]))).toBe(lookSearch(PLAYER, [40, 50]));
  });

  it("treat an unknown who like any link and let the rest decode", () => {
    const search = "?who=nobody&wear=40.50";
    expect(readWho(search, DRESS_CHARACTERS)).toEqual({ kind: "unknown" });
    expect(studioLinkParams(PLAYER, search).ids).toEqual([40, 50]);
  });
});

describe("what character mode may touch", () => {
  it("never reads or writes the player's look and offers no player-only tools", () => {
    for (const character of DRESS_CHARACTERS) {
      const policy = studioPolicy(character);
      expect(policy.readsPlayerLook).toBe(false);
      expect(policy.writesPlayerLook).toBe(false);
      expect(policy.appearance).toBe(false);
      expect(policy.imports).toBe(false);
      expect(policy.poses).toBe(true);
      expect(policy.random).toBe(false);
      expect(policy.minicorner).toBe(false);
      expect(policy.neverBare).toBe(true);
      expect(policy.hideEmptyCategories).toBe(true);
    }
  });

  it("leaves the player flow as it was", () => {
    const policy = studioPolicy(null);
    expect(policy).toMatchObject({
      readsPlayerLook: true,
      writesPlayerLook: true,
      appearance: true,
      imports: true,
      poses: true,
      random: true,
      minicorner: true,
      neverBare: false,
      hideEmptyCategories: false,
      savedLooksKey: "mp-studio-looks",
    });
  });

  it("keeps saved looks in one key per character, apart from the player's", () => {
    expect(savedLooksKeyFor(null)).toBe(SAVED_LOOKS_KEY);
    expect(SAVED_LOOKS_KEY).toBe("mp-studio-looks");
    const keys = DRESS_CHARACTERS.map((character) => studioPolicy(character).savedLooksKey);
    expect(new Set(keys).size).toBe(18);
    for (const key of keys) {
      expect(key.startsWith(CHARACTER_LOOKS_PREFIX)).toBe(true);
      expect(key).not.toBe(SAVED_LOOKS_KEY);
      expect(key).not.toBe("mp-character");
    }
    expect(savedLooksKeyFor("manna")).toBe("mp-studio-looks-n-manna");
  });
});

describe("never showing a bare character", () => {
  const worn = (...ids: number[]) => resolveOutfit(MEDIUM, { pieces: Object.fromEntries(ids.map((id) => [MEDIUM.pieces[String(id)].slot, id])) }).worn;

  it("names the slots that cover a body", () => {
    expect(COVERING_SLOTS).toEqual(["dress", "top", "bottom", "shoes"]);
    expect(mustBeLoaded(MEDIUM.pieces["101"])).toBe(true);
    expect(mustBeLoaded(MEDIUM.pieces["900001"])).toBe(true);
    expect(mustBeLoaded(MEDIUM.pieces["104"])).toBe(false);
    expect(mustBeLoaded(MEDIUM.pieces["105"])).toBe(false);
  });

  it("applies an outfit once every covering piece and default is loaded", () => {
    const outfit = worn(101);
    expect(dressVerdict(outfit, outfit.map(() => true))).toBe("apply");
  });

  it("refuses an outfit when a covering piece or a starter default failed", () => {
    const outfit = worn(101);
    for (const [at, entry] of outfit.entries()) {
      if (!mustBeLoaded(entry.piece)) continue;
      expect(dressVerdict(outfit, outfit.map((_, other) => other !== at))).toBe("refuse");
    }
  });

  it("applies when only an accessory is missing, and still counts it as missing elsewhere", () => {
    const outfit = worn(101, 104, 105);
    const hat = outfit.findIndex((entry) => entry.piece.slot === "hat");
    const held = outfit.findIndex((entry) => entry.piece.slot === "handheld");
    expect(hat).toBeGreaterThan(-1);
    expect(dressVerdict(outfit, outfit.map((_, at) => at !== hat && at !== held))).toBe("apply");
  });

  it("refuses an outfit that has nothing covering in it at all", () => {
    const hatOnly = [{ piece: MEDIUM.pieces["104"], file: "r/104.glb", hiddenParts: [], swap: null }];
    expect(dressVerdict(hatOnly, [true])).toBe("refuse");
    expect(dressVerdict([], [])).toBe("refuse");
  });

  it("treats a piece that has not finished loading as not loaded", () => {
    const outfit = worn(101);
    expect(dressVerdict(outfit, [])).toBe("refuse");
  });

  it("keeps the old look after a refusal, and shows the unavailable note only if nothing was shown", () => {
    expect(refusalOutcome(true)).toBe("keep");
    expect(refusalOutcome(false)).toBe("unavailable");
  });
});
