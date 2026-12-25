import type { VoyageIslet, VoyageThing, VoyageZone } from "@/app/components/tools/VoyageGuide";
import type { DataCell, DataTable } from "@/lib/data-tables";

export interface VoyageItem {
  slug: string;
  name: string;
  tree: boolean;
  trees: string[];
}

export interface ItemMatch {
  slug: string;
  name: string;
  tree: boolean;
  slugs: ReadonlySet<string>;
  islets: { zone: string; islet: VoyageIslet }[];
}

export function thingSlug(thing: VoyageThing): string | null {
  const last = thing.href?.split("/").pop();
  return last ? decodeURIComponent(last) : null;
}

export function growsItem(islet: VoyageIslet, slugs: ReadonlySet<string>): boolean {
  return islet.specialties.some((thing) => slugs.has(thingSlug(thing) ?? ""));
}

export function findItem(
  zones: readonly VoyageZone[],
  items: readonly VoyageItem[],
  slug: string | null,
): ItemMatch | null {
  if (!slug) return null;
  const known = items.find((item) => item.slug === slug);
  const slugs = new Set([slug, ...(known?.trees ?? [])]);
  const islets = zones.flatMap((zone) =>
    zone.islets.filter((islet) => growsItem(islet, slugs)).map((islet) => ({ zone: zone.id, islet })),
  );
  const name =
    known?.name ??
    islets.flatMap(({ islet }) => islet.specialties).find((thing) => thingSlug(thing) === slug)?.name;
  return name ? { slug, name, tree: known?.tree ?? false, slugs, islets } : null;
}

export function matchesQuery(islet: VoyageIslet, needle: string): boolean {
  return (
    islet.name.toLowerCase().includes(needle) ||
    [...islet.creatures, ...islet.specialties].some((thing) => thing.name.toLowerCase().includes(needle))
  );
}

export function otherZonesWith(zones: readonly VoyageZone[], current: string, needle: string): VoyageZone[] {
  if (!needle) return [];
  return zones.filter((zone) => zone.id !== current && zone.islets.some((islet) => matchesQuery(islet, needle)));
}

type Named = { slug: string; name: string };

const refsIn = (cell: DataCell): string[] =>
  Array.isArray(cell) ? cell.flatMap((item) => (item.ref ? [item.ref] : [])) : [];

const rowsOf = (table: DataTable | null, id: string) =>
  table?.sections.find((section) => section.id === id)?.rows ?? [];

export function voyageItems(
  growth: DataTable | null,
  drops: DataTable | null,
  pages: ReadonlyMap<string, Named>,
): VoyageItem[] {
  const treesOf = new Map<string, Set<string>>();
  const trees = new Set<string>();
  const pairs = [
    ...rowsOf(growth, "chopping").map((row) => [row.plant, row.drop]),
    ...rowsOf(growth, "trees").map((row) => [row.plant, row.wood]),
  ];
  for (const [plants, woods] of pairs) {
    for (const plant of refsIn(plants)) {
      trees.add(plant);
      for (const wood of refsIn(woods)) treesOf.set(wood, (treesOf.get(wood) ?? new Set()).add(plant));
    }
  }
  const ores = rowsOf(drops, "stone-deposits").flatMap((row) => refsIn(row.item));
  return [...new Set([...trees, ...treesOf.keys(), ...ores])].flatMap((id) => {
    const page = pages.get(id);
    if (!page) return [];
    return [
      {
        ...page,
        tree: trees.has(id),
        trees: [...(treesOf.get(id) ?? [])].flatMap((plant) => pages.get(plant)?.slug ?? []),
      },
    ];
  });
}
