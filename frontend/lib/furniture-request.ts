import type { DataCell, DataTable } from "@/lib/data-tables";
import type { FurnitureSketch } from "@/lib/furniture-index";
import type { Furniture, Localized, Recipe, TagId } from "@/types/game-data";

export const REQUESTS_TABLE = "neighbor-requests";
const MATERIAL_CATEGORY = /^Furniture \+ (.+)$/;
const SURFACES: ReadonlySet<string> = new Set(["furniture:flooring", "furniture:wall", "furniture:bridge"]);
const CARD_FROM_CALLS = /^Starsea Call\b/;
const SOURCE_ROW = "Obtained from";
export const REQUEST_BUYS = 3;

export interface FurnitureRequest {
  slug: string;
  material: TagId;
  neighbor: string;
  request: Localized;
  details: Localized;
}

function words(cell: DataCell | undefined): Localized | null {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell) ? cell : null;
}

export function furnitureRequest(row: Readonly<Record<string, DataCell>>): FurnitureRequest | null {
  const material = MATERIAL_CATEGORY.exec(words(row.category)?.eng ?? "")?.[1];
  const request = words(row.request);
  const details = words(row.details);
  const neighbor = Array.isArray(row.neighbor) ? row.neighbor[0]?.ref : undefined;
  if (!material || !request || !details || !neighbor) return null;
  const slug = material.trim().toLowerCase().replace(/\s+/g, "-");
  return { slug, material: `material:${slug}`, neighbor, request, details };
}

export function furnitureRequests(table: DataTable | null | undefined): FurnitureRequest[] {
  return (table?.sections ?? []).flatMap((section) => section.rows.flatMap((row) => furnitureRequest(row) ?? []));
}

export function requestAnchor({ slug }: Pick<FurnitureRequest, "slug">): string {
  return `request-${slug}`;
}

type Piece = { materials: readonly TagId[]; sub: TagId | null; leaf: TagId | null };

function counts(piece: Piece, request: Pick<FurnitureRequest, "material">): boolean {
  return piece.materials.includes(request.material) && ![piece.sub, piece.leaf].some((tag) => tag && SURFACES.has(tag));
}

export function countsFor(piece: Pick<Furniture, "materials" | "subType" | "leafType">, request: FurnitureRequest): boolean {
  return counts(
    { materials: piece.materials?.value ?? [], sub: piece.subType?.value ?? null, leaf: piece.leafType?.value ?? null },
    request,
  );
}

export interface RequestPieces {
  buy: { id: string; price: number }[];
  craft: string | null;
}

export function requestPieces(
  request: Pick<FurnitureRequest, "material">,
  sketches: Iterable<FurnitureSketch>,
  prices: ReadonlyMap<string, number>,
  recipes: readonly Pick<Recipe, "output" | "materials" | "extra">[],
): RequestPieces {
  const fits = [...sketches].filter((sketch) => counts(sketch, request));
  const buy = fits
    .flatMap(({ id, no }) => (prices.has(id) ? [{ id, no, price: prices.get(id)! }] : []))
    .sort((a, b) => a.price - b.price || a.no - b.no)
    .slice(0, REQUEST_BUYS)
    .map(({ id, price }) => ({ id, price }));
  const recipeOf = new Map(recipes.flatMap((recipe) => (recipe.output ? [[recipe.output.id, recipe] as const] : [])));
  const craftable = fits
    .filter((sketch) => sketch.way?.type === "craft")
    .flatMap((sketch) => {
      const recipe = recipeOf.get(sketch.id);
      if (!recipe || recipe.materials.length === 0) return [];
      const source = recipe.extra?.find((row) => row.label.eng === SOURCE_ROW)?.value.eng ?? "";
      if (CARD_FROM_CALLS.test(source)) return [];
      return [{ id: sketch.id, no: sketch.no, total: recipe.materials.reduce((sum, each) => sum + each.qty, 0), kinds: recipe.materials.length }];
    })
    .sort((a, b) => a.total - b.total || a.kinds - b.kinds || a.no - b.no);
  return { buy, craft: craftable[0]?.id ?? null };
}
