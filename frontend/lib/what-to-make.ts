import { getBacklinks, refOf, resolveRefs } from "@/lib/api";
import { rankedSpecialties } from "@/lib/islet-specialties";
import { getWhere } from "@/lib/where";
import type { Entity, EntityRef, Recipe } from "@/types/game-data";

const FROM_MOST_TREES: ReadonlySet<string> = new Set(["broken-wood", "tree-sap"]);
export const PIECES_NAMED = 3;

export interface MadePiece {
  piece: Entity;
  amount: number;
}

export interface MakeRow {
  source: Entity | null;
  material: Entity;
  pieces: MadePiece[];
  total: number;
}

export function biggestUses(material: string, recipes: readonly Entity[]): { recipe: Recipe; amount: number }[] {
  return recipes
    .flatMap((recipe) => {
      const amount =
        recipe.kind === "recipe" ? recipe.materials.find((each) => each.item.id === material)?.qty : undefined;
      return recipe.kind === "recipe" && amount !== undefined ? [{ recipe, amount }] : [];
    })
    .sort((a, b) => b.amount - a.amount || (a.recipe.name.eng ?? "").localeCompare(b.recipe.name.eng ?? ""));
}

async function rowFor(material: Entity, source: Entity | null): Promise<MakeRow[]> {
  const recipes = (await getBacklinks(refOf(material))).find((group) => group.relation === "usedIn")?.entities ?? [];
  const uses = biggestUses(material.id, recipes);
  if (uses.length === 0) return [];
  const top = uses.slice(0, PIECES_NAMED);
  const made = await resolveRefs(top.flatMap(({ recipe }) => (recipe.output ? [recipe.output] : [])));
  const byId = new Map<string, Entity>(made.map((piece) => [piece.id, piece]));
  const pieces = top.map(({ recipe, amount }) => ({ piece: byId.get(recipe.output?.id ?? "") ?? recipe, amount }));
  return [{ source, material, pieces, total: uses.length }];
}

async function materialsOf(specialty: Entity): Promise<{ material: Entity; source: Entity | null }[]> {
  const drops = specialty.kind === "forage" ? ((await getWhere(refOf(specialty)))?.drops ?? []) : [];
  const wanted = drops.flatMap(({ ref }): EntityRef[] =>
    ref && !FROM_MOST_TREES.has(ref.slug) ? [{ kind: ref.kind, id: ref.id }] : [],
  );
  const dropped = await resolveRefs(wanted);
  return [{ material: specialty, source: null }, ...dropped.map((material) => ({ material, source: specialty }))];
}

export async function whatToMake(specialties: readonly Entity[]): Promise<MakeRow[]> {
  const rows = await Promise.all(
    rankedSpecialties(specialties).map(async (specialty) => {
      const materials = await materialsOf(specialty);
      return (await Promise.all(materials.map(({ material, source }) => rowFor(material, source)))).flat();
    }),
  );
  return rows.flat();
}
