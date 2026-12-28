import type { Furniture } from "@/types/game-data";

const PATHS = "Paths & Bridges";
const LEAF_NOUNS: Readonly<Record<string, string>> = {
  "furniture:bridge": "bridge",
  "furniture:streetlamp": "streetlamp",
  "furniture:fence": "fence",
  "furniture:wall-30059": "gardenWall",
};
const SUB_NOUNS: Readonly<Record<string, string>> = {
  "Street Decor": "street",
  "Farm Decor": "farm",
  "Playground Decor": "playground",
  "Water Features": "water",
  "Water Decor": "afloat",
  "Rock Features": "rock",
  "Landscape Plants": "landscape",
  Structures: "structure",
  "Building Elements": "building",
};
const TOOL_NOUNS: Readonly<Record<string, string>> = {
  "furniture:workbench": "workbench",
  "furniture:cooking-counter": "counter",
  "furniture:special-tool": "tool",
};
const PATH_NAME = /\bpath$/i;
const STEPS_NAME = /\bsteps$/i;

type Piece = Pick<Furniture, "category" | "subCategory" | "leafType" | "name">;

export interface PieceNoun {
  key: "detail.lead.furniturePlanet" | "detail.lead.furnitureTool";
  noun: string;
}

export function pieceNoun(piece: Piece): PieceNoun | null {
  const leaf = piece.leafType?.value ?? "";
  const sub = piece.subCategory ?? "";
  const name = (piece.name.eng ?? "").trim();
  const tool = TOOL_NOUNS[leaf];
  if (tool) return { key: "detail.lead.furnitureTool", noun: tool };
  const outside =
    LEAF_NOUNS[leaf] ??
    (leaf === "furniture:incline" ? (STEPS_NAME.test(name) ? "steps" : "ramp") : undefined) ??
    (sub === PATHS ? (PATH_NAME.test(name) ? "path" : "decal") : SUB_NOUNS[sub]) ??
    (piece.category === "outdoor" ? "outdoor" : undefined);
  return outside ? { key: "detail.lead.furniturePlanet", noun: outside } : null;
}
