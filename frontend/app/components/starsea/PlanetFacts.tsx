import type { ReactNode } from "react";
import { ItemLinks } from "@/app/components/starsea/ItemLinks";
import type { Locale } from "@/i18n/locales";
import { loadTable } from "@/lib/data-blocks";
import type { ShownItem } from "@/lib/data-view";
import { gridOf } from "@/lib/starsea-groups";

const TABLE = "galaxy-comparison";
const SECTIONS = ["starmap-neighbors", "planet-exclusive-creatures", "islet-specialty-creatures"] as const;

export interface PlanetSection {
  id: string;
  title: string;
  body: ReactNode;
}

export async function planetSections(planetName: string | undefined, locale: Locale): Promise<PlanetSection[]> {
  if (!planetName) return [];
  const table = await loadTable(TABLE, locale);
  if (!table) return [];
  return SECTIONS.flatMap((id) => {
    const section = table.sections.find((entry) => entry.id === id);
    if (!section) return [];
    const keep = section.source.rows.map((row) => {
      const galaxy = row.galaxy;
      return typeof galaxy === "object" && galaxy !== null && !Array.isArray(galaxy) && galaxy.eng === planetName;
    });
    const mine = {
      ...section,
      rows: section.rows.filter((_, at) => keep[at]),
      source: { ...section.source, rows: section.source.rows.filter((_, at) => keep[at]) },
    };
    if (mine.rows.length === 0) return [];
    if (id === "starmap-neighbors") {
      const items: ShownItem[] = mine.rows.flatMap((row) => {
        const at = mine.columns.findIndex((column) => column.key === "neighbor");
        const cell = row[at];
        return Array.isArray(cell) ? cell : [];
      });
      return [{ id: `galaxy-${id}`, title: section.title, body: <ItemLinks items={items} /> }];
    }
    const grid = gridOf(mine, "galaxy", "category", "creature");
    const galaxy = grid.across[0];
    return [
      {
        id: `galaxy-${id}`,
        title: section.title,
        body: (
          <div className="flex flex-col gap-3">
            {grid.down.map((category) => (
              <div key={category.key}>
                <h3 className="mb-1.5 text-small font-extrabold text-muted">{category.label}</h3>
                <ItemLinks items={galaxy ? grid.items(category.key, galaxy.key) : []} />
              </div>
            ))}
          </div>
        ),
      },
    ];
  });
}
