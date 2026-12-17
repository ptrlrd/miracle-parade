import { describe, expect, it } from "vitest";
import { packLook } from "@/lib/character";
import {
  cardCodeFromSearch,
  cardCodeFromUrl,
  lookClothing,
  matchingSetName,
  searchFrom,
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
    expect(cardCodeFromSearch(`l=${SHARED}`)).toBe(SHARED);
    expect(cardCodeFromSearch(`l=${SHARED.slice(0, -1)}m`)).toBeNull();
    expect(cardCodeFromSearch("l=")).toBeNull();
    expect(cardCodeFromSearch("")).toBeNull();
    expect(cardCodeFromSearch("utm_source=discord")).toBeNull();
  });

  it("derives the card code from an old wear link", () => {
    expect(cardCodeFromSearch("wear=1005.1001.1002&full=1")).toBe("AQED6AcAAkYm");
    expect(cardCodeFromSearch("wear=42&hair=12")).toBe("AQQBKRhp2w");
    expect(cardCodeFromSearch("wear=nothing")).toBeNull();
  });

  it("reads the first value of repeated search params", () => {
    expect(searchFrom({ l: [SHARED, "other"], empty: undefined, pose: "wave" })).toBe(`l=${SHARED}&pose=wave`);
  });

  it("takes the card code from a share url", () => {
    expect(cardCodeFromUrl(`https://miracleparade.com/jpn/tools/my-look?l=${SHARED}`)).toBe(SHARED);
    expect(cardCodeFromUrl(`https://miracleparade.com/tools/outfit-studio?l=${SHARED}`)).toBe(SHARED);
    expect(cardCodeFromUrl(`https://miracleparade.com/jpn/tools/outfit-studio?l=${SHARED}`)).toBe(SHARED);
    expect(cardCodeFromUrl("https://miracleparade.com/tools/my-look?wear=1.2")).toBeNull();
    expect(cardCodeFromUrl("not a url")).toBeNull();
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
