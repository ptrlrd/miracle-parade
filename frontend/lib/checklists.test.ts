import { describe, expect, it } from "vitest";
import { PIECES_MAX, mergeFoundPieces } from "./blueprints";
import {
  CHECKLISTS_MAX,
  addNamedPiece,
  defaultTitle,
  mergeScan,
  parseChecklists,
  parseDraft,
  progressOf,
  setHave,
  tickPiece,
  withPieces,
  type Checklist,
} from "./checklists";

const CHAIR = "furniture.10";
const LAMP = "furniture.12";
const ID = "list-0001";

function checklist(patch: Partial<Checklist> = {}): Checklist {
  return {
    id: ID,
    title: "Garden",
    code: "",
    source: { type: "own", id: "" },
    pieces: [
      { ref: CHAIR, qty: 6, name: "Chair" },
      { ref: LAMP, qty: 1, name: "Lamp" },
    ],
    have: {},
    earlier: {},
    createdAt: "2026-12-25T00:00:00.000Z",
    updatedAt: "2026-12-25T00:00:00.000Z",
    ...patch,
  };
}

const read = (lists: Record<string, unknown>) => parseChecklists(JSON.stringify(lists));
const nameOf = (ref: string) => `Name of ${ref}`;
const many = (count: number) =>
  Array.from({ length: count }, (_, at) => ({ ref: `furniture.${1000 + at}`, qty: 1, name: `Piece ${at}` }));

describe("ticking and counting", () => {
  it("counts from none to all and back, and never past either end", () => {
    let list = checklist();
    for (let count = 1; count <= 6; count += 1) list = setHave(list, CHAIR, count);
    expect(progressOf(list)).toEqual({ have: 6, need: 7 });
    expect(setHave(list, CHAIR, 7).have[CHAIR]).toBe(6);
    expect(setHave(list, CHAIR, 0).have).toEqual({});
    expect(setHave(list, CHAIR, -1).have).toEqual({});
  });

  it("restores the earlier count when a tick is taken back, also after a reload", () => {
    const ticked = tickPiece(setHave(checklist(), CHAIR, 2), CHAIR, true);
    expect(ticked.have[CHAIR]).toBe(6);
    const reloaded = read({ [ID]: ticked })[ID];
    expect(tickPiece(reloaded, CHAIR, false).have[CHAIR]).toBe(2);
  });

  it("goes to none when a piece counted up to all is unticked", () => {
    const counted = setHave(tickPiece(setHave(checklist(), CHAIR, 2), CHAIR, true), CHAIR, 6);
    expect(tickPiece(counted, CHAIR, false).have).toEqual({});
  });

  it("leaves the list alone when nothing changes or the piece is not on it", () => {
    const list = checklist();
    expect(tickPiece(list, CHAIR, false)).toBe(list);
    expect(tickPiece(list, "furniture.99", true)).toBe(list);
    expect(setHave(list, "furniture.99", 1)).toBe(list);
  });
});

describe("editing the pieces", () => {
  it("drops the count of a removed piece and trims one that is now too high", () => {
    const list = checklist({ have: { [CHAIR]: 5, [LAMP]: 1 } });
    const edited = withPieces(list, [{ ref: CHAIR, qty: 3, name: "Chair" }]);
    expect(edited.have).toEqual({ [CHAIR]: 3 });
    expect(withPieces(list, [])).toBe(list);
  });

  it("never unticks to a full count after the needed amount went down", () => {
    const ticked = tickPiece(setHave(checklist(), CHAIR, 4), CHAIR, true);
    const edited = withPieces(ticked, [{ ref: CHAIR, qty: 3, name: "Chair" }]);
    expect(tickPiece(edited, CHAIR, false).have[CHAIR]).toBe(2);
  });

  it("adds by name, counts up a repeat, and stops at the piece limit", () => {
    const once = addNamedPiece([], CHAIR, "Chair");
    expect(addNamedPiece(once, CHAIR, "Chair")).toEqual([{ ref: CHAIR, qty: 2, name: "Chair" }]);
    const full = many(PIECES_MAX);
    expect(addNamedPiece(full, CHAIR, "Chair")).toHaveLength(PIECES_MAX);
    expect(addNamedPiece(full, "furniture.1000", "Piece 0")[0].qty).toBe(2);
  });
});

describe("scans", () => {
  const found = [
    { ref: CHAIR, qty: 4 },
    { ref: LAMP, qty: 2 },
  ];

  it("keeps the larger count of a repeated piece in the share form", () => {
    const once = mergeFoundPieces([], found);
    expect(mergeFoundPieces(once, found)).toEqual(found);
    expect(mergeFoundPieces(once, [{ ref: CHAIR, qty: 9 }, { ref: LAMP, qty: 1 }])).toEqual([
      { ref: CHAIR, qty: 9 },
      { ref: LAMP, qty: 2 },
    ]);
  });

  it("does not double a list scanned twice and says how many were repeated", () => {
    const first = mergeScan([], found, nameOf);
    expect(first).toMatchObject({ added: 2, repeated: 0, leftOut: 0 });
    const second = mergeScan(first.pieces, [...found, { ref: "furniture.13", qty: 1 }], nameOf);
    expect(second).toMatchObject({ added: 1, repeated: 2, leftOut: 0 });
    expect(second.pieces.map((piece) => piece.qty)).toEqual([4, 2, 1]);
    expect(second.pieces[0].name).toBe(`Name of ${CHAIR}`);
  });

  it("leaves out what does not fit", () => {
    const merged = mergeScan(many(PIECES_MAX - 1), found, nameOf);
    expect(merged).toMatchObject({ added: 1, leftOut: 1 });
    expect(merged.pieces).toHaveLength(PIECES_MAX);
  });
});

describe("reading what was saved", () => {
  it("reads nothing from missing or broken storage", () => {
    for (const raw of [null, "", "{", "[]", "null", "3", '"text"']) expect(parseChecklists(raw), String(raw)).toEqual({});
    expect(parseDraft("{")).toEqual({ title: "", code: "", pieces: [] });
  });

  it("keeps the sound parts of a damaged list and drops the rest", () => {
    const lists = read({
      [ID]: {
        ...checklist(),
        title: 7,
        pieces: [
          { ref: CHAIR, qty: 2, name: "Chair" },
          { ref: CHAIR, qty: 9, name: "Chair again" },
          { ref: "clothing.1", qty: 1, name: "Hat" },
          { ref: LAMP, qty: "x" },
          null,
        ],
        have: { [CHAIR]: 50, "furniture.99": 3, __proto__: 4 },
      },
      "no spaces allowed": checklist(),
      "list-0002": { pieces: [] },
      "list-0003": null,
    });
    expect(Object.keys(lists)).toEqual([ID]);
    expect(lists[ID].pieces).toEqual([{ ref: CHAIR, qty: 2, name: "Chair" }]);
    expect(lists[ID].have).toEqual({ [CHAIR]: 2 });
    expect(lists[ID].title).toBe("");
  });

  it("keeps to the limits", () => {
    const lists = read(
      Object.fromEntries(
        Array.from({ length: CHECKLISTS_MAX + 5 }, (_, at) => [`list-${1000 + at}`, checklist({ pieces: many(200) })]),
      ),
    );
    expect(Object.keys(lists)).toHaveLength(CHECKLISTS_MAX);
    expect(lists["list-1000"].pieces).toHaveLength(PIECES_MAX);
  });

  it("numbers the default name past the ones in use", () => {
    const numbered = (number: number) => (number === 1 ? "My blueprint" : `My blueprint ${number}`);
    expect(defaultTitle({}, numbered)).toBe("My blueprint");
    const lists = read({ [ID]: checklist({ title: "My blueprint" }), "list-0002": checklist({ title: "My blueprint 2" }) });
    expect(defaultTitle(lists, numbered)).toBe("My blueprint 3");
  });
});
