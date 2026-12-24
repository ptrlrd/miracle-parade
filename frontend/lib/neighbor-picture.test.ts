import { describe, expect, it } from "vitest";
import type { IndexEntry } from "@/lib/search-index";
import { canPickEntry, hasNeighborPicture, pickableRefs } from "./neighbor-picture";

function entry(id: string, icon?: string, kind: IndexEntry["kind"] = "neighbor"): IndexEntry {
  return { id, kind, slug: id, name: id, catalogNo: 1, icon };
}

describe("which Neighbors can be chosen for a passport", () => {
  it("accepts a CDN icon and refuses none or a site placeholder", () => {
    expect(hasNeighborPicture("https://cdn.miracleparade.com/icons/0003Npc_Gelian_s.webp")).toBe(true);
    expect(hasNeighborPicture("/art/kookoo.svg")).toBe(false);
    expect(hasNeighborPicture(undefined)).toBe(false);
    expect(hasNeighborPicture(null)).toBe(false);
  });

  it("only restricts Neighbors", () => {
    expect(canPickEntry(entry("a", undefined, "clothing"))).toBe(true);
    expect(canPickEntry(entry("a"))).toBe(false);
  });

  it("hides stored picks without a picture and keeps unknown ones", () => {
    const index = new Map([
      ["neighbor.1", entry("neighbor.1", "https://cdn.miracleparade.com/icons/a.webp")],
      ["neighbor.2", entry("neighbor.2", "/art/x.svg")],
    ]);
    expect(pickableRefs(["neighbor.2", "neighbor.1", "neighbor.9"], index)).toEqual(["neighbor.1", "neighbor.9"]);
    expect(pickableRefs(["neighbor.2"], null)).toEqual(["neighbor.2"]);
  });
});
