import { describe, expect, it } from "vitest";
import { checkOutfit, lookCodeFrom, postPicture } from "./blueprints";
import { packLook, readManifest, type CharacterManifest } from "./character";
import { characterForPost, dressInPieces } from "./outfit-post";

function piece(slot: string, extra: Record<string, unknown> = {}) {
  return { file: `p/${slot}.glb`, name: { eng: slot }, slot, hides: [], attach: null, tints: [], ...extra };
}

const manifest = readManifest({
  version: 1,
  body: { file: "body.glb" },
  slots: [
    { id: "hair", label: { eng: "Hair" } },
    { id: "eyes", label: { eng: "Eyes" } },
    { id: "top", label: { eng: "Top" } },
    { id: "bottom", label: { eng: "Bottom" } },
    { id: "dress", label: { eng: "Dress" } },
    { id: "shoes", label: { eng: "Shoes" } },
  ],
  pieces: {
    "10": piece("hair"),
    "11": piece("hair"),
    "20": piece("eyes"),
    "40": piece("top"),
    "41": piece("top"),
    "50": piece("bottom"),
    "60": piece("dress", { blocks: ["top", "bottom"] }),
    "70": piece("shoes"),
  },
}) as CharacterManifest;

const saved = { pieces: { hair: 10, eyes: 20, top: 40, bottom: 50, shoes: 70 }, skin: "2", hair_color: "3" };

describe("dressing the saved character in a post's pieces", () => {
  it("keeps hair, eyes and colors and replaces the clothes", () => {
    const dressed = dressInPieces(manifest, saved, ["clothing.41"]);
    expect(dressed.look).toEqual({ pieces: { hair: 10, eyes: 20, top: 41 }, skin: "2", hair_color: "3" });
    expect(dressed).toMatchObject({ worn: 1, skipped: 0 });
  });

  it("lets a one-piece replace the top and bottom the way the studio does", () => {
    const dressed = dressInPieces(manifest, saved, ["clothing.41", "clothing.50", "clothing.60", "clothing.70"]);
    expect(dressed.look.pieces).toEqual({ hair: 10, eyes: 20, dress: 60, shoes: 70 });
  });

  it("skips pieces with no model and counts them", () => {
    const dressed = dressInPieces(manifest, null, ["clothing.999", "clothing.straw-hat", "clothing.70", "clothing.70"]);
    expect(dressed.look.pieces).toEqual({ shoes: 70 });
    expect(dressed).toMatchObject({ worn: 1, skipped: 2 });
  });

  it("changes the hair when the post lists a hairstyle", () => {
    expect(dressInPieces(manifest, saved, ["clothing.11"]).look.pieces).toEqual({ hair: 11, eyes: 20 });
  });
});

describe("the character a post saves", () => {
  it("applies a whole studio look over the saved character", () => {
    const code = packLook({ ids: [41, 50], colors: { skin: "1" }, pose: null, full: false })!;
    const look = characterForPost(manifest, saved, { look: code, pieces: [{ ref: "clothing.60" }] });
    expect(look?.pieces).toMatchObject({ hair: 10, top: 41, bottom: 50 });
    expect(look?.skin).toBe("1");
  });

  it("falls back to the listed pieces and gives nothing when none can be worn", () => {
    expect(characterForPost(manifest, saved, { look: "", pieces: [{ ref: "clothing.60" }] })?.pieces).toEqual({
      hair: 10,
      eyes: 20,
      dress: 60,
    });
    expect(characterForPost(manifest, saved, { look: "", pieces: [{ ref: "clothing.999" }] })).toBeNull();
    expect(characterForPost(manifest, saved, { look: "not-a-real-look-code", pieces: [] })).toBeNull();
  });
});

describe("outfit post fields", () => {
  it("reads a look code from a code or a pasted studio link", () => {
    expect(lookCodeFrom("AREHwNgDAAAAANsHAwpnbG92ZS1wb3NlGXg")).toBe("AREHwNgDAAAAANsHAwpnbG92ZS1wb3NlGXg");
    expect(lookCodeFrom("https://miracleparade.com/tools/my-look?l=AREHwNgDAAAAANsH")).toBe("AREHwNgDAAAAANsH");
    expect(lookCodeFrom("https://miracleparade.com/tools/outfit-studio?l=AREHwNgDAAAAANsH")).toBe("AREHwNgDAAAAANsH");
    expect(lookCodeFrom("https://miracleparade.com/jpn/tools/outfit-studio?l=AREHwNgDAAAAANsH")).toBe("AREHwNgDAAAAANsH");
    expect(lookCodeFrom("/minicorner/outfits/share?look=AREHwNgDAAAAANsH")).toBe("AREHwNgDAAAAANsH");
    expect(lookCodeFrom("https://example.com/?wear=1.2")).toBe("");
    expect(lookCodeFrom("short")).toBe("");
    expect(lookCodeFrom(null)).toBe("");
  });

  it("needs a name and either a look or a piece", () => {
    const draft = { title: " Beach  day ", note: "", look: "", pieces: ["clothing.70", "clothing.70", "furniture.5"] };
    expect(checkOutfit(draft)).toEqual({
      ok: true,
      outfit: { kind: "outfit", look: "", title: "Beach day", note: "", pieces: [{ ref: "clothing.70", qty: 1 }] },
    });
    expect(checkOutfit({ ...draft, title: "" })).toMatchObject({ field: "title", error: "title" });
    expect(checkOutfit({ ...draft, pieces: [] })).toMatchObject({ field: "pieces", error: "empty" });
    expect(checkOutfit({ ...draft, look: "nope" })).toMatchObject({ field: "look", error: "look" });
    expect(checkOutfit({ ...draft, pieces: [], look: "AREHwNgDAAAAANsH" })).toMatchObject({ ok: true });
  });

  it("uses the studio card as the picture when a post has no screenshot", () => {
    const shot = { large: "https://x/a.webp", small: "https://x/a-640.webp" };
    expect(postPicture({ image: shot, lookCard: "https://x/card.webp" })).toBe(shot);
    expect(postPicture({ image: null, lookCard: "https://x/card.webp" })).toEqual({
      large: "https://x/card.webp",
      small: "https://x/card.webp",
    });
    expect(postPicture({ image: null, lookCard: null })).toBeNull();
  });
});
