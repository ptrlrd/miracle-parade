import { describe, expect, it } from "vitest";
import { checkPlanetShare, fileSizeLabel, planetFileUrl, planetHref } from "./planet-share";

const DRAFT = { title: "  Clover   Hollow ", note: " Koi pond by the gate ", server: "europe" };
const FILE = { type: "image/png", size: 500_000 };

describe("checking a planet share", () => {
  it("accepts an image with tidy details", () => {
    expect(checkPlanetShare(DRAFT, FILE)).toEqual({
      ok: true,
      share: { title: "Clover Hollow", note: "Koi pond by the gate", server: "europe" },
    });
    expect(checkPlanetShare({ ...DRAFT, note: "" }, { type: "image/webp", size: 8 * 1024 * 1024 })).toMatchObject({
      ok: true,
    });
  });

  it("checks the file first", () => {
    expect(checkPlanetShare(DRAFT, null)).toEqual({ ok: false, field: "file", error: "file" });
    expect(checkPlanetShare(DRAFT, { type: "image/png", size: 0 })).toMatchObject({ error: "file" });
    expect(checkPlanetShare(DRAFT, { type: "image/gif", size: 10 })).toMatchObject({ error: "fileType" });
    expect(checkPlanetShare(DRAFT, { type: "", size: 10 })).toMatchObject({ error: "fileType" });
    expect(checkPlanetShare(DRAFT, { type: "image/jpeg", size: 8 * 1024 * 1024 + 1 })).toMatchObject({
      error: "fileSize",
    });
  });

  it("names the detail that is wrong", () => {
    expect(checkPlanetShare({ ...DRAFT, title: " " }, FILE)).toMatchObject({ field: "title", error: "title" });
    expect(checkPlanetShare({ ...DRAFT, title: "t".repeat(61) }, FILE)).toMatchObject({
      field: "title",
      error: "titleLong",
    });
    expect(checkPlanetShare({ ...DRAFT, title: "www.example.com" }, FILE)).toMatchObject({ error: "link" });
    expect(checkPlanetShare({ ...DRAFT, server: "" }, FILE)).toMatchObject({ field: "server", error: "server" });
    expect(checkPlanetShare({ ...DRAFT, note: "n".repeat(201) }, FILE)).toMatchObject({
      field: "note",
      error: "planetNoteLong",
    });
    expect(checkPlanetShare({ ...DRAFT, note: "add @mochi" }, FILE)).toMatchObject({ field: "note", error: "mention" });
  });
});

describe("planet share addresses and sizes", () => {
  it("builds page and file addresses", () => {
    expect(planetHref("abc")).toBe("/tools/planet-gallery/abc");
    expect(planetFileUrl("a b", "thumb")).toBe("/api/editor/planets/a%20b/thumb");
  });

  it("labels file sizes", () => {
    expect(fileSizeLabel(500)).toBe("1 KB");
    expect(fileSizeLabel(250_000)).toBe("244 KB");
    expect(fileSizeLabel(3 * 1024 * 1024)).toBe("3.0 MB");
  });
});
