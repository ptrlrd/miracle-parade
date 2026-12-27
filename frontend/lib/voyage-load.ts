import type {
  VoyageEncounter,
  VoyageIslet,
  VoyageThing,
  VoyageZone,
} from "@/app/components/tools/VoyageGuide";
import type { Locale } from "@/i18n/locales";
import { listEntities, resolveRefs } from "@/lib/api";
import { getDataTable, type DataCell, type DataItem } from "@/lib/data-tables";
import { rowRefs } from "@/lib/data-view";
import { entityHref } from "@/lib/entity-links";
import { isletPage } from "@/lib/islets";
import { localize } from "@/lib/localize";
import { artSource } from "@/lib/placeholder-art";
import { voyageItems, type VoyageItem } from "@/lib/voyage-item";
import { voyageSpot } from "@/lib/voyage-spots";
import type { Entity, EntityKind, Localized } from "@/types/game-data";

const SKILL_FOR_KIND: Record<string, string> = {
  Ore: "mining",
  Crop: "harvesting",
  "Saltwater Fish": "fishing",
  "Freshwater Fish": "fishing",
  "Freshwater and Saltwater Fish": "fishing",
  Insect: "bug-catching",
  "Shore-Dweller": "beachcombing",
};
const LEVELS = ["Expert", "Enthusiast"];
const ZONE_MAP: Record<string, { name: string; ratio: number; station: [number, number] }> = {
  "hexia-h83": { name: "hexia", ratio: 1006 / 966, station: [0.4291, 0.5919] },
  "season-of-snowfall-h84": {
    name: "saiji01",
    ratio: 1246 / 1020,
    station: [0.5164, 0.5683],
  },
  "taffeh-t31": { name: "tafa", ratio: 990 / 958, station: [0.428, 0.415] },
};
const REF_BATCH = 150;
const LEAD_BREAK = /^[^:：·・–-]*?\s*[:：·・–-]\s*/u;

type Row = Record<string, DataCell>;

function commonLead(names: string[]): string {
  if (names.length < 2) return "";
  let shared = names[0];
  for (const name of names.slice(1)) {
    let at = 0;
    while (at < shared.length && at < name.length && shared[at] === name[at]) at += 1;
    shared = shared.slice(0, at);
  }
  return LEAD_BREAK.exec(shared)?.[0] ?? "";
}

function isLocalized(cell: DataCell): cell is Localized {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell);
}

export interface VoyageData {
  zones: VoyageZone[];
  encounters: VoyageEncounter[];
}

const optionalTable = (key: string) => getDataTable(key).catch(() => null);

export async function loadVoyageItems(locale: Locale): Promise<VoyageItem[]> {
  const [growth, drops, gathered] = await Promise.all([
    optionalTable("growth-stages"),
    optionalTable("drops"),
    listEntities("forage"),
  ]);
  const pages = new Map(
    gathered.map((entity) => [entity.id, { slug: entity.slug, name: localize(entity.name, locale) }]),
  );
  return voyageItems(growth, drops, pages);
}

export async function loadVoyage(locale: Locale): Promise<VoyageData> {
  const [islets, companions, isletPages] = await Promise.all([
    getDataTable("islets"),
    getDataTable("voyage-companions"),
    listEntities("islet"),
  ]);
  const read = (cell: DataCell) => (isLocalized(cell) ? localize(cell, locale) : "");
  const english = (cell: DataCell) => (isLocalized(cell) ? (cell.eng ?? "") : "");
  const list = (cell: DataCell): DataItem[] => (Array.isArray(cell) ? cell : []);

  const rows: Row[] = [
    ...(islets?.sections ?? []).flatMap((section) => section.rows),
    ...(companions?.sections ?? []).flatMap((section) => section.rows),
  ];
  const ids = rowRefs(rows);
  const batches: string[][] = [];
  for (let at = 0; at < ids.length; at += REF_BATCH) batches.push(ids.slice(at, at + REF_BATCH));
  const entities = (
    await Promise.all(
      batches.map((batch) =>
        resolveRefs(batch.map((id) => ({ kind: id.split(".")[0] as EntityKind, id }))),
      ),
    )
  ).flat();
  const byId = new Map<string, Entity>(entities.map((entity) => [entity.id, entity]));
  const thing = (item: DataItem): VoyageThing => {
    const entity = item.ref ? byId.get(item.ref) : undefined;
    return entity
      ? {
          name: localize(entity.name, locale),
          href: entityHref(entity),
          art: artSource(entity),
        }
      : { name: localize(item.name, locale) };
  };

  const ownPage = (row: Row): Pick<VoyageIslet, "href" | "mapped"> => {
    const page = isletPage(isletPages, english(row.islet));
    return page ? { href: entityHref(page), ...(page.map ? { mapped: true } : {}) } : {};
  };
  const skills = companions?.sections[0];
  const helpers = (kind: string): VoyageZone["islets"][number]["companions"] => {
    const skill = SKILL_FOR_KIND[kind];
    if (!skill || !skills) return [];
    return LEVELS.flatMap((level) =>
      skills.rows
        .filter((row) => english(row[skill]) === level)
        .map((row) => ({
          ...thing(list(row.neighbor)[0]),
          level: read(row[skill]),
        })),
    );
  };
  const skillName = (kind: string): string => {
    const column = skills?.columns.find((entry) => entry.key === SKILL_FOR_KIND[kind]);
    return column ? localize(column.label, locale) : "";
  };

  const zones: VoyageZone[] = (islets?.sections ?? [])
    .filter((section) => section.id !== "encounters")
    .map((section) => ({
      id: section.id,
      title: localize(section.title, locale),
      map: ZONE_MAP[section.id] ?? null,
      islets: section.rows.map((row) => ({
        name: read(row.islet),
        ...ownPage(row),
        kind: read(row.kind),
        kindKey: english(row.kind),
        id: typeof row.id === "number" ? row.id : null,
        icon: typeof row.icon === "string" ? row.icon : "",
        spot: voyageSpot(section.id, row.id),
        unlock: read(row.unlock),
        tiers: [...english(row.tiers).matchAll(/(\d+)%/g)].map((match) => Number(match[1])),
        creatures: list(row.creatures).map(thing),
        specialties: list(row.specialties).map(thing),
        skill: skillName(english(row.kind)),
        companions: helpers(english(row.kind)),
      })),
    }));
  const encounterRows = islets?.sections.find((section) => section.id === "encounters")?.rows ?? [];
  const sharedPrefix = commonLead(encounterRows.map((row) => read(row.islet)));
  const encounters: VoyageEncounter[] = encounterRows.map((row) => ({
    name: read(row.islet).slice(sharedPrefix.length),
    galaxy: read(row.galaxy),
    neighbors: list(row.neighbor).map(thing),
  }));
  return { zones, encounters };
}
