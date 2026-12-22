import { describe, expect, it } from "vitest";
import type { Entity, Neighbor } from "@/types/game-data";
import { houseRequestRows } from "./house-request-rows";

const piece = (id: string, name: string): Entity =>
  ({ id, kind: "furniture", slug: id.split(".")[1], name: { eng: name } }) as unknown as Entity;

const neighbor = (id: string, name: string, kind: "potted" | "table", count: number): Neighbor =>
  ({
    id,
    kind: "neighbor",
    slug: name.toLowerCase(),
    name: { eng: name },
    houseRequest: {
      value: {
        questName: { eng: `${name}'s Decoration Quest` },
        buy: { entity: { kind: "furniture", id: "furniture.1" }, price: 300 },
        craft: { entity: { kind: "furniture", id: "furniture.2" } },
        category: {
          kind,
          prepare: { eng: kind === "potted" ? "Prepare a 1x1 potted plant" : "Prepare a 1x1 table" },
          qualifying: Array.from({ length: count }, (_, at) => ({ kind: "furniture", id: `furniture.${at + 10}` })),
        },
        confidence: "data",
      },
    },
  }) as unknown as Neighbor;

describe("the house setup request table", () => {
  const byId = new Map([
    ["furniture.1", piece("furniture.1", "Fabricart Stool")],
    ["furniture.2", piece("furniture.2", "Clay Pot")],
  ]);
  const rows = houseRequestRows(
    [neighbor("neighbor.1019", "Heyu", "potted", 58), neighbor("neighbor.11", "Manna", "table", 25)],
    byId,
    "eng",
    (count) => `See all ${count}`,
  );

  it("has one row per Neighbor with a request, in the order given", () => {
    expect(rows).toHaveLength(2);
    expect(rows[0][1]).toBe("Heyu's Decoration Quest");
    expect(rows[1][1]).toBe("Manna's Decoration Quest");
  });

  it("links the pieces and the Neighbor's own request section", () => {
    expect(rows[0][0]).toEqual([{ name: "Heyu", href: "/neighbors/heyu#house-setup" }]);
    expect(rows[0][2]).toEqual([{ name: "Fabricart Stool", href: "/furniture/1" }]);
    expect(rows[0][3]).toBe(300);
  });

  it("opens the list filtered to the pieces that qualify, by the request's own kind", () => {
    expect(rows[0][5]).toEqual([
      { name: "Prepare a 1x1 potted plant" },
      { name: "See all 58", href: "/furniture?request=potted" },
    ]);
    expect((rows[1][5] as { href?: string }[])[1].href).toBe("/furniture?request=table");
  });

  it("leaves a piece cell empty when the piece cannot be found", () => {
    const missing = houseRequestRows([neighbor("neighbor.12", "Medowlyn", "potted", 1)], new Map(), "eng", String);
    expect(missing[0][2]).toBeNull();
    expect(missing[0][4]).toBeNull();
  });
});
