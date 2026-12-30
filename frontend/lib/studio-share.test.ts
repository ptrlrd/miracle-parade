import { describe, expect, it } from "vitest";
import { DRESS_CHARACTERS } from "@/lib/dress-roster";
import { packLook } from "@/lib/character";
import {
  cardCodeFromSearch,
  cardCodeFor,
  cardCodeFromUrl,
  lookClothing,
  matchingSetName,
  searchFrom,
  splitCardCode,
} from "@/lib/studio-share";

const SHARED = "AR0Hq9YDaQAAANcBX6oEDAhjaGVlci11cERl";
const VECTORS: [Parameters<typeof packLook>[0], string][] = [
  [{ ids: [], colors: {}, pose: null, full: true }, "AQEAyJ0"],
  [{ ids: [1001, 1002, 1005], colors: {}, pose: null, full: true }, "AQED6AcAAkYm"],
  [
    {
      ids: [3100021, 3200450, 3300012, 3500777],
      colors: { skin: "3", hair_color: "pink-2", eye_color: "0" },
      pose: "wave",
      full: true,
    },
    "AR8E9Jq9AcyQBumJBrygDAYLcGluay0yAAR3YXZlG7I",
  ],
  [{ ids: [42], colors: { hair_color: "12" }, pose: null, full: false }, "AQQBKRhp2w"],
];

describe("studio share cards", () => {
  it("packs the same codes the backend tests check", () => {
    for (const [look, code] of VECTORS) expect(packLook(look)).toBe(code);
  });

  it("takes the card code from a packed link", () => {
    expect(cardCodeFromSearch(`l=${SHARED}`, DRESS_CHARACTERS)).toBe(SHARED);
    expect(cardCodeFromSearch(`l=${SHARED.slice(0, -1)}m`, DRESS_CHARACTERS)).toBeNull();
    expect(cardCodeFromSearch("l=", DRESS_CHARACTERS)).toBeNull();
    expect(cardCodeFromSearch("", DRESS_CHARACTERS)).toBeNull();
    expect(cardCodeFromSearch("utm_source=discord", DRESS_CHARACTERS)).toBeNull();
  });

  it("derives the card code from an old wear link", () => {
    expect(cardCodeFromSearch("wear=1005.1001.1002&full=1", DRESS_CHARACTERS)).toBe("AQED6AcAAkYm");
    expect(cardCodeFromSearch("wear=42&hair=12", DRESS_CHARACTERS)).toBe("AQQBKRhp2w");
    expect(cardCodeFromSearch("wear=nothing", DRESS_CHARACTERS)).toBeNull();
  });

  it("reads the first value of repeated search params", () => {
    expect(searchFrom({ l: [SHARED, "other"], empty: undefined, pose: "wave" })).toBe(`l=${SHARED}&pose=wave`);
  });

  it("takes the card code from a share url", () => {
    expect(cardCodeFromUrl(`https://miracleparade.com/jpn/tools/outfit-studio?l=${SHARED}`, DRESS_CHARACTERS)).toBe(SHARED);
    expect(cardCodeFromUrl("https://miracleparade.com/tools/outfit-studio?wear=1.2", DRESS_CHARACTERS)).toBeNull();
    expect(cardCodeFromUrl("not a url", DRESS_CHARACTERS)).toBeNull();
  });

  it("names the set when the look wears exactly its clothes", () => {
    const clothing = [
      { id: "clothing.1001", category: "top" },
      { id: "clothing.1002", category: "bottom" },
      { id: "clothing.1005", category: "hair" },
      { id: "clothing.1009", category: "shoes" },
    ];
    const sets = [
      { name: "Partial", pieces: [{ kind: "clothing" as const, id: "clothing.1001" }] },
      {
        name: "Stroll",
        pieces: [
          { kind: "clothing" as const, id: "clothing.1001" },
          { kind: "clothing" as const, id: "clothing.1002" },
          { kind: "clothing" as const, id: "clothing.1005" },
        ],
      },
    ];
    const worn = lookClothing("AQED6AcAAkYm", clothing);
    expect(worn).toEqual([1001, 1002]);
    expect(matchingSetName(worn, clothing, sets)).toBe("Stroll");
    expect(matchingSetName([1001, 1002, 1009], clothing, sets)).toBeNull();
    expect(matchingSetName([], clothing, sets)).toBeNull();
  });
});

describe("studio share cards for Neighbors", () => {
  it("gives each character its own code for the same outfit", () => {
    const manna = cardCodeFromSearch(`who=manna&l=${SHARED}`, DRESS_CHARACTERS);
    const heyu = cardCodeFromSearch(`who=heyu&l=${SHARED}`, DRESS_CHARACTERS);
    expect(manna).toBe(`n11.${SHARED}`);
    expect(heyu).toBe(`n1019.${SHARED}`);
    expect(new Set([manna, heyu, cardCodeFromSearch(`l=${SHARED}`, DRESS_CHARACTERS)]).size).toBe(3);
    expect(cardCodeFromSearch(`wear=42&hair=12&who=glenn`, DRESS_CHARACTERS)).toBe("n3.AQQBKRhp2w");
  });

  it("keeps the player's code unchanged, also for an unknown or empty who", () => {
    for (const who of ["", "nobody", "__proto__", "MANNA", "n11"]) {
      expect(cardCodeFromSearch(`who=${who}&l=${SHARED}`, DRESS_CHARACTERS)).toBe(SHARED);
    }
    expect(cardCodeFor(SHARED, null, DRESS_CHARACTERS)).toBe(SHARED);
    expect(cardCodeFor(SHARED, undefined, DRESS_CHARACTERS)).toBe(SHARED);
  });

  it("uses the same code on the upload side and the page side", () => {
    expect(cardCodeFromUrl(`https://miracleparade.com/tools/outfit-studio?who=heyu&l=${SHARED}`, DRESS_CHARACTERS)).toBe(
      cardCodeFromSearch(`who=heyu&l=${SHARED}`, DRESS_CHARACTERS),
    );
    expect(cardCodeFromUrl(`https://miracleparade.com/tools/outfit-studio?l=${SHARED}`, DRESS_CHARACTERS)).toBe(SHARED);
    expect(cardCodeFromUrl(`https://miracleparade.com/tools/outfit-studio?who=heyu&l=bad`, DRESS_CHARACTERS)).toBeNull();
  });

  it("splits a code back into the character and the look", () => {
    expect(splitCardCode(`n1019.${SHARED}`, DRESS_CHARACTERS)).toEqual({ look: SHARED, characterId: 1019 });
    expect(splitCardCode(SHARED, DRESS_CHARACTERS)).toEqual({ look: SHARED, characterId: null });
    expect(splitCardCode(`n999999.${SHARED}`, DRESS_CHARACTERS)).toEqual({ look: `n999999.${SHARED}`, characterId: null });
    expect(splitCardCode("n11.", DRESS_CHARACTERS)).toEqual({ look: "n11.", characterId: null });
  });
});
