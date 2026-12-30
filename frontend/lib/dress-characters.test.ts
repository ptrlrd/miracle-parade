import { describe, expect, it } from "vitest";
import { listEntities } from "./api";
import { readManifest } from "./character";
import {
  DRESSUP_URL,
  dressManifestUrl,
  dressStudioHref,
  findDressCharacter,
  neighborEntityId,
  readWho,
  withCurrentBody,
  withStance,
  withWho,
} from "./dress-characters";
import {
  DRESS_CHARACTERS,
  dressCharacterByEntityId,
  publicDressCharacters,
  publicDressPeople,
} from "./dress-roster";

const dressCharacterBySlug = (slug: string | null | undefined) => findDressCharacter(slug, DRESS_CHARACTERS);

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

describe("the body model address", () => {
  const manifestFor = (file: string) => readManifest({ body: { file, segments: { chest: ["top_205"] } }, pieces: {} })!;

  it("moves a body to the current folder and keeps everything else", () => {
    const before = manifestFor("b/1010.glb");
    const after = withCurrentBody(before);
    expect(after.body.file).toBe("b2/1010.glb");
    expect({ ...after, body: { ...after.body, file: before.body.file } }).toEqual(before);
    expect(before.body.file).toBe("b/1010.glb");
  });

  it("leaves bodies alone that are already current or kept elsewhere", () => {
    for (const file of ["b2/1010.glb", "body.glb", "x/b/1010.glb"]) {
      expect(withCurrentBody(manifestFor(file)).body.file).toBe(file);
    }
  });

  it("keeps the stance a character gets", () => {
    const manna = withCurrentBody(withStance(manifestFor("b/11.glb"), dressCharacterBySlug("manna")!));
    expect(manna.body.file).toBe("b2/11.glb");
    expect(manna.body.stance).toHaveLength(6);
  });
});

describe("the people the studio offers", () => {
  const everyone = DRESS_CHARACTERS.map((character) => ({
    id: neighborEntityId(character),
    name: { eng: `Name of ${character.slug}`, jpn: `${character.slug}の名前` },
    icon: `/${character.slug}.webp`,
  }));
  const hidden = ["neighbor.1005", "neighbor.1015"];
  const released = everyone.filter((neighbor) => !hidden.includes(neighbor.id));

  it("leaves out a neighbor that is not in the public data", () => {
    const people = publicDressPeople(released, "eng");
    expect(people).toHaveLength(16);
    expect(people.map((person) => neighborEntityId(person)).filter((id) => hidden.includes(id))).toEqual([]);
    expect(people.map((person) => person.name).filter((name) => !name.startsWith("Name of "))).toEqual([]);
  });

  it("gives the passport the same characters as the studio", () => {
    for (const neighbors of [released, everyone, []]) {
      const slugs = publicDressPeople(neighbors, "eng").map((person) => person.slug);
      expect(publicDressCharacters(neighbors).map((character) => character.slug)).toEqual(slugs);
    }
  });

  it("offers the neighbor with its own settings once it is public", () => {
    const people = publicDressPeople(everyone, "jpn");
    expect(people.map((person) => person.slug)).toEqual(DRESS_CHARACTERS.map((character) => character.slug));
    expect(people.find((person) => person.id === 1015)).toEqual({
      ...dressCharacterByEntityId("neighbor.1015"),
      name: "nerinaの名前",
      icon: "/nerina.webp",
    });
  });

  it("does not open a hidden neighbor from an old link", () => {
    expect(readWho("?who=nerina&l=abc", publicDressPeople(released, "eng"))).toEqual({ kind: "unknown" });
    expect(readWho("?who=nerina&l=abc", publicDressPeople(everyone, "eng"))).toMatchObject({
      kind: "character",
      character: { id: 1015, size: "medium" },
    });
  });

  it("skips public neighbors that have no dress-up model", async () => {
    const fixtures = await listEntities("neighbor");
    expect(fixtures.length).toBeGreaterThan(0);
    expect(publicDressPeople(fixtures, "eng")).toEqual([]);
    expect(publicDressPeople([...fixtures, everyone[0]], "eng").map((person) => person.slug)).toEqual(["glenn"]);
  });
});

describe("the who parameter", () => {
  it("means the player when it is absent", () => {
    expect(readWho("", DRESS_CHARACTERS)).toEqual({ kind: "player" });
    expect(readWho("?l=abc&skin=2", DRESS_CHARACTERS)).toEqual({ kind: "player" });
  });

  it("reads a known slug and flags an unknown one", () => {
    expect(readWho("?who=tika&wear=1", DRESS_CHARACTERS)).toEqual({
      kind: "character",
      character: dressCharacterBySlug("tika"),
    });
    expect(readWho("?who=nobody", DRESS_CHARACTERS)).toEqual({ kind: "unknown" });
    expect(readWho("?who=", DRESS_CHARACTERS)).toEqual({ kind: "unknown" });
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
