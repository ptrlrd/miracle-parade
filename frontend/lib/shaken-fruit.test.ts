import { expect, it } from "vitest";
import type { DataMention } from "@/lib/data-tables";
import type { Entity } from "@/types/game-data";
import { linkFruit } from "./shaken-fruit";

it("links a shaken fruit that has a page and leaves one without a page as text", () => {
  const drops = {
    key: "drops",
    title: {},
    section: { id: "tree-shaking", title: {}, columns: [] },
    rows: [{ item: [{ name: { eng: "Apple" } }] }, { item: [{ name: { eng: "Mango" } }] }],
  } as DataMention;
  const pages = [{ id: "crop.1", name: { eng: "Apple" } }] as unknown as Entity[];
  expect(linkFruit(drops, pages).rows.map((row) => row.item)).toEqual([
    [{ name: { eng: "Apple" }, ref: "crop.1" }],
    [{ name: { eng: "Mango" } }],
  ]);
});
