import { describe, expect, it } from "vitest";
import {
  addSavedLook,
  MAX_SAVED_LOOKS,
  newLookId,
  parseSavedLooks,
  removeSavedLook,
  renameSavedLook,
  serializeSavedLooks,
} from "./saved-looks";

const look = { pieces: { top: 40 } };

describe("parseSavedLooks", () => {
  it("reads nothing from missing, broken or foreign storage", () => {
    for (const raw of [null, "", "{", "[]", JSON.stringify({ v: 2, looks: [] }), JSON.stringify({ v: 1 })]) {
      expect(parseSavedLooks(raw)).toEqual([]);
    }
  });

  it("drops invalid entries and keeps the rest, newest first", () => {
    const raw = JSON.stringify({
      v: 1,
      looks: [
        { id: "a", name: " First ", look, savedAt: 1 },
        { id: "b", name: "Second", look: { pieces: {} }, pose: "wave", savedAt: 2 },
        { id: "bad id!", name: "x", look, savedAt: 3 },
        { id: "c", name: "   ", look, savedAt: 4 },
        { id: "d", name: "No look", savedAt: 5 },
        { id: "e", name: "Bad pose", look, pose: "../x", savedAt: 6 },
        { id: "a", name: "Duplicate", look, savedAt: 7 },
      ],
    });
    expect(parseSavedLooks(raw)).toEqual([
      { id: "e", name: "Bad pose", look, savedAt: 6 },
      { id: "b", name: "Second", look: { pieces: {} }, pose: "wave", savedAt: 2 },
      { id: "a", name: "First", look, savedAt: 1 },
    ]);
  });
});

describe("changing saved looks", () => {
  it("adds newest first, caps the list and round-trips through storage", () => {
    let looks = addSavedLook([], { id: "a", name: "A", look, savedAt: 1 });
    for (let at = 0; at < MAX_SAVED_LOOKS + 5; at++) {
      looks = addSavedLook(looks, { id: `n${at}`, name: `Look ${at}`, look, pose: "wave", savedAt: at + 2 });
    }
    expect(looks).toHaveLength(MAX_SAVED_LOOKS);
    expect(looks[0].name).toBe(`Look ${MAX_SAVED_LOOKS + 4}`);
    expect(parseSavedLooks(serializeSavedLooks(looks))).toEqual(looks);
  });

  it("trims long names, renames and removes", () => {
    const looks = addSavedLook([], { id: "a", name: "x".repeat(90), look, savedAt: 1 });
    expect(looks[0].name).toHaveLength(60);
    expect(renameSavedLook(looks, "a", "  New   name ")[0].name).toBe("New name");
    expect(renameSavedLook(looks, "a", "   ")[0].name).toBe(looks[0].name);
    expect(removeSavedLook(looks, "a")).toEqual([]);
  });

  it("makes storage-safe ids", () => {
    expect(newLookId(1_700_000_000_000, 0.5)).toMatch(/^[\w-]{1,40}$/);
  });
});
