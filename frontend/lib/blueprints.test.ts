import { describe, expect, it } from "vitest";
import {
  EMPTY_BLUEPRINT,
  EMPTY_QUERY,
  addPiece,
  blueprintSearch,
  checkBlueprint,
  draftOfBlueprint,
  fitImage,
  fitsUpload,
  groupPieces,
  isBlueprintId,
  pageCount,
  parseBlueprintQuery,
  threadComments,
  isHandle,
  previewPieces,
  readBlueprintTags,
  removePiece,
  setQty,
  sizeOf,
  tagNames,
  toggleTag,
  type Blueprint,
} from "./blueprints";

describe("the gallery address", () => {
  it("reads every filter from the query string", () => {
    expect(
      parseBlueprintQuery("server=asia&place=101&style=9&piece=furniture.1269&size=medium&sort=new&page=3"),
    ).toEqual({
      following: false,
      q: "",
      server: "asia",
      place: 101,
      style: 9,
      piece: "furniture.1269",
      size: "medium",
      sort: "new",
      page: 3,
    });
  });

  it("drops values it does not know", () => {
    expect(
      parseBlueprintQuery("server=moon&place=-1&style=x&piece=clothing.5&size=huge&sort=old&page=0"),
    ).toEqual(EMPTY_QUERY);
    expect(parseBlueprintQuery("page=501").page).toBe(1);
    expect(parseBlueprintQuery("piece=furniture.<b>").piece).toBe("");
    expect(parseBlueprintQuery(`q=${"x".repeat(80)}`).q).toHaveLength(60);
    expect(parseBlueprintQuery("sort=trending&following=1")).toMatchObject({ sort: "trending", following: true });
  });

  it("writes only what differs from the defaults", () => {
    expect(blueprintSearch(EMPTY_QUERY)).toBe("");
    const query = { ...EMPTY_QUERY, server: "tw" as const, place: 1001, sort: "new" as const, page: 2 };
    expect(blueprintSearch(query)).toBe("server=tw&place=1001&sort=new&page=2");
    expect(parseBlueprintQuery(blueprintSearch(query))).toEqual(query);
  });

  it("counts pages", () => {
    expect(pageCount(0, 24)).toBe(1);
    expect(pageCount(24, 24)).toBe(1);
    expect(pageCount(25, 24)).toBe(2);
    expect(pageCount(1_000_000, 24)).toBe(500);
  });

  it("knows a blueprint id", () => {
    expect(isBlueprintId("6f1c2a5e-0d7b-4c11-9a8e-2b3c4d5e6f70")).toBe(true);
    expect(isBlueprintId("share")).toBe(false);
  });
});

describe("pieces", () => {
  const pieces = [
    { ref: "furniture.1", qty: 2 },
    { ref: "forage.7", qty: 1 },
    { ref: "item.3", qty: 5 },
    { ref: "crop.4", qty: 3 },
    { ref: "furniture.2", qty: 1 },
  ];

  it("groups furniture, plants and the rest", () => {
    expect(groupPieces(pieces)).toEqual([
      { group: "furniture", pieces: [pieces[0], pieces[4]] },
      { group: "plants", pieces: [pieces[1], pieces[3]] },
      { group: "other", pieces: [pieces[2]] },
    ]);
    expect(groupPieces([])).toEqual([]);
  });

  it("shows a preview with a count of the rest", () => {
    expect(previewPieces(pieces, 5)).toEqual({ shown: pieces, more: 0 });
    expect(previewPieces(pieces, 3)).toEqual({ shown: pieces.slice(0, 2), more: 3 });
  });

  it("sorts a count into a size", () => {
    expect(sizeOf(0)).toBe("small");
    expect(sizeOf(15)).toBe("small");
    expect(sizeOf(16)).toBe("medium");
    expect(sizeOf(35)).toBe("medium");
    expect(sizeOf(36)).toBe("large");
  });

  it("adds, counts and removes pieces", () => {
    const one = addPiece([], "furniture.1");
    expect(one).toEqual([{ ref: "furniture.1", qty: 1 }]);
    expect(addPiece(one, "furniture.1")).toEqual([{ ref: "furniture.1", qty: 2 }]);
    expect(setQty(one, "furniture.1", 5000)).toEqual([{ ref: "furniture.1", qty: 999 }]);
    expect(setQty(one, "furniture.1", 0)).toEqual([{ ref: "furniture.1", qty: 1 }]);
    expect(setQty(one, "furniture.1", Number.NaN)).toEqual([{ ref: "furniture.1", qty: 1 }]);
    expect(removePiece(one, "furniture.1")).toEqual([]);
  });

  it("keeps at most the allowed tags, dropping the oldest", () => {
    expect(toggleTag([], 101, 2)).toEqual([101]);
    expect(toggleTag([101, 102], 103, 2)).toEqual([102, 103]);
    expect(toggleTag([101, 102], 101, 2)).toEqual([102]);
  });
});

describe("pictures", () => {
  it("scales wide pictures down to the upload width", () => {
    expect(fitImage(3200, 1800)).toEqual({ width: 1600, height: 900 });
    expect(fitImage(1200, 900)).toEqual({ width: 1200, height: 900 });
    expect(fitImage(4000, 1)).toEqual({ width: 1600, height: 1 });
    expect(fitImage(0, 100)).toEqual({ width: 0, height: 0 });
  });

  it("checks the encoded size", () => {
    expect(fitsUpload("data:image/webp;base64,AAAA")).toBe(true);
    expect(fitsUpload("data:text/plain;base64,AAAA")).toBe(false);
    expect(fitsUpload(`data:image/jpeg;base64,${"A".repeat(2_000_000)}`)).toBe(false);
  });
});

describe("checking a blueprint", () => {
  const draft = {
    ...EMPTY_BLUEPRINT,
    server: "europe",
    title: "  Cozy   koi pond ",
    code: " BP-7Q2K-99 ",
    creator: " Mochi ",
    note: " small yard ",
    placeTags: [1013, 1013],
    styleTags: [17],
    pieces: [
      { ref: "furniture.1269", qty: 2 },
      { ref: "furniture.1269", qty: 1 },
      { ref: "forage.12", qty: 4 },
    ],
  };

  it("cleans a good blueprint", () => {
    expect(checkBlueprint(draft)).toEqual({
      ok: true,
      blueprint: {
        remixOf: null,
        server: "europe",
        title: "Cozy koi pond",
        code: "BP-7Q2K-99",
        creator: "Mochi",
        note: "small yard",
        placeTags: [1013],
        styleTags: [17],
        pieces: [
          { ref: "furniture.1269", qty: 3 },
          { ref: "forage.12", qty: 4 },
        ],
      },
    });
  });

  it("names the field that is wrong", () => {
    expect(checkBlueprint({ ...draft, server: "" })).toMatchObject({ field: "server", error: "server" });
    expect(checkBlueprint({ ...draft, title: " " })).toMatchObject({ field: "title", error: "title" });
    expect(checkBlueprint({ ...draft, title: "t".repeat(61) })).toMatchObject({ error: "titleLong" });
    expect(checkBlueprint({ ...draft, title: "see www.example.com" })).toMatchObject({ field: "title", error: "link" });
    expect(checkBlueprint({ ...draft, code: "ab" })).toMatchObject({ field: "code", error: "code" });
    expect(checkBlueprint({ ...draft, creator: "c".repeat(31) })).toMatchObject({ field: "creator", error: "creatorLong" });
    expect(checkBlueprint({ ...draft, placeTags: [] })).toMatchObject({ field: "placeTags", error: "places" });
    expect(checkBlueprint({ ...draft, placeTags: [101, 102, 103] })).toMatchObject({ error: "placesMany" });
    expect(checkBlueprint({ ...draft, styleTags: [1, 2, 3] })).toMatchObject({ error: "stylesMany" });
    expect(checkBlueprint({ ...draft, pieces: [{ ref: "furniture.1", qty: 0 }] })).toMatchObject({ field: "pieces", error: "qty" });
    expect(
      checkBlueprint({
        ...draft,
        pieces: Array.from({ length: 151 }, (_, at) => ({ ref: `item.${at}`, qty: 1 })),
      }),
    ).toMatchObject({ error: "piecesMany" });
    expect(checkBlueprint({ ...draft, note: "n".repeat(201) })).toMatchObject({ field: "note", error: "noteLong" });
    expect(checkBlueprint({ ...draft, note: "@mochi" })).toMatchObject({ field: "note", error: "mention" });
  });

  it("turns a saved blueprint back into a draft", () => {
    const saved: Blueprint = {
      id: "6f1c2a5e-0d7b-4c11-9a8e-2b3c4d5e6f70",
      kind: "blueprint",
      look: "",
      lookCard: null,
      server: "asia",
      title: "Reading nook",
      code: "BP-1",
      note: "",
      creator: "",
      placeTags: [106],
      styleTags: [],
      pieces: [{ ref: "furniture.5", qty: 1 }],
      pieceCount: 1,
      image: null,
      images: [],
      by: null,
      remixOf: "0a1c2a5e-0d7b-4c11-9a8e-2b3c4d5e6f70",
      comments: 0,
      likes: 3,
      sharedOn: "2026-12-10",
    };
    const back = draftOfBlueprint(saved);
    expect(back).toMatchObject({
      server: "asia",
      title: "Reading nook",
      placeTags: [106],
      remixOf: "0a1c2a5e-0d7b-4c11-9a8e-2b3c4d5e6f70",
    });
    expect(back.pieces).not.toBe(saved.pieces);
  });
});

describe("tag names", () => {
  const table = {
    groups: [
      { id: 4, name: { eng: "Home & Living", jpn: "自宅ライフ" } },
      { id: 1, name: { eng: "Style Elements" } },
    ],
    sections: [
      {
        id: "places",
        rows: [
          { id: 101, group: 4, name: { eng: "Bedroom", jpn: "寝室" } },
          { id: "102", group: 4, name: { eng: "Living Room" } },
          { id: 999, group: 4, name: {} },
        ],
      },
      { id: "styles", rows: [{ id: 1, group: 1, name: { eng: "Romantic" } }] },
    ],
  };

  it("reads groups and names in the page language", () => {
    expect(readBlueprintTags(table, "jpn")).toEqual({
      places: [
        {
          id: 4,
          name: "自宅ライフ",
          tags: [
            { id: 101, name: "寝室" },
            { id: 102, name: "Living Room" },
          ],
        },
      ],
      styles: [{ id: 1, name: "Style Elements", tags: [{ id: 1, name: "Romantic" }] }],
    });
    expect(tagNames(readBlueprintTags(table, "eng").places).get(102)).toBe("Living Room");
  });

  it("copes with a missing table", () => {
    expect(readBlueprintTags(null, "eng")).toEqual({ places: [], styles: [] });
  });
});

describe("comment threads", () => {
  const comment = (id: string, parentId: string | null) => ({ id, parentId, body: id, by: null, at: "2026-12-16T00:00:00Z" });

  it("puts replies under the comment they answer and keeps orphans", () => {
    const threads = threadComments([comment("a", null), comment("b", "a"), comment("c", null), comment("d", "gone")]);
    expect(threads.map(({ top, replies }) => [top.id, replies.map((each) => each.id)])).toEqual([
      ["a", ["b"]],
      ["c", []],
      ["d", []],
    ]);
  });

  it("checks handles", () => {
    expect(isHandle("cozy_maker")).toBe(true);
    expect(isHandle("ab")).toBe(false);
    expect(isHandle("-dash")).toBe(false);
    expect(isHandle("Upper")).toBe(false);
  });
});
