import { describe, expect, it } from "vitest";
import {
  DRESS_CHARACTERS,
  DRESSUP_URL,
  dressCharacterByEntityId,
  dressCharacterBySlug,
  dressManifestUrl,
  dressStudioHref,
  neighborEntityId,
  readWho,
  withWho,
} from "./dress-characters";

describe("the dress-up roster", () => {
  it("lists eighteen characters with unique ids and slugs", () => {
    expect(DRESS_CHARACTERS).toHaveLength(18);
    expect(new Set(DRESS_CHARACTERS.map((entry) => entry.id)).size).toBe(18);
    expect(new Set(DRESS_CHARACTERS.map((entry) => entry.slug)).size).toBe(18);
    for (const entry of DRESS_CHARACTERS) expect(entry.slug).toMatch(/^[a-z]+$/);
  });

  it("gives every character one of the three body sizes", () => {
    const sizes = (size: string) => DRESS_CHARACTERS.filter((entry) => entry.size === size).map((entry) => entry.slug);
    expect(sizes("small")).toEqual(["glenn", "isaki", "tika"]);
    expect(sizes("big")).toEqual(["mobai", "dorjelang"]);
    expect(sizes("medium")).toHaveLength(13);
  });

  it("finds a character by slug and by neighbor entity id", () => {
    expect(dressCharacterBySlug("manna")?.id).toBe(11);
    expect(dressCharacterByEntityId("neighbor.1007")?.slug).toBe("mobai");
    expect(neighborEntityId(dressCharacterBySlug("glenn")!)).toBe("neighbor.3");
    for (const entry of DRESS_CHARACTERS) {
      expect(dressCharacterByEntityId(neighborEntityId(entry))).toBe(entry);
      expect(dressCharacterBySlug(entry.slug)).toBe(entry);
    }
  });

  it("finds nobody for names that are not in the roster", () => {
    for (const unknown of ["", "Manna", "player", "neighbor.3", "constructor", "__proto__", null, undefined]) {
      expect(dressCharacterBySlug(unknown)).toBeNull();
    }
    for (const unknown of ["neighbor.4", "neighbor.manna", "11", "", null, undefined]) {
      expect(dressCharacterByEntityId(unknown)).toBeNull();
    }
  });

  it("points each character at its own manifest under the dressup folder", () => {
    const mobai = dressCharacterBySlug("mobai")!;
    expect(dressManifestUrl(mobai)).toBe(`${DRESSUP_URL}/mp/1007.json`);
    expect(DRESSUP_URL.endsWith("/dressup")).toBe(true);
  });
});

describe("the who parameter", () => {
  it("means the player when it is absent", () => {
    expect(readWho("")).toEqual({ kind: "player" });
    expect(readWho("?l=abc&skin=2")).toEqual({ kind: "player" });
  });

  it("reads a known slug and flags an unknown one", () => {
    expect(readWho("?who=tika&wear=1")).toEqual({ kind: "character", character: dressCharacterBySlug("tika") });
    expect(readWho("?who=nobody")).toEqual({ kind: "unknown" });
    expect(readWho("?who=")).toEqual({ kind: "unknown" });
  });

  it("puts who first and leaves the rest of the link alone", () => {
    expect(withWho("manna", "")).toBe("?who=manna");
    expect(withWho("manna", "?l=abc")).toBe("?who=manna&l=abc");
    expect(withWho("manna", "?wear=1.2&skin=3&full=1")).toBe("?who=manna&wear=1.2&skin=3&full=1");
    expect(withWho("manna", "?who=glenn&l=abc")).toBe("?who=manna&l=abc");
  });

  it("changes nothing for the player", () => {
    for (const search of ["", "?l=abc", "?wear=1.2&pose=wave&full=1"]) expect(withWho(null, search)).toBe(search);
  });

  it("builds the link the character pages use", () => {
    expect(dressStudioHref("/tools/outfit-studio", "heyu")).toBe("/tools/outfit-studio?who=heyu");
  });
});
