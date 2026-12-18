import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import {
  VoyageGuide,
  type VoyageEncounter,
  type VoyageThing,
  type VoyageZone,
} from "@/app/components/tools/VoyageGuide";
import { Tag } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { resolveRefs } from "@/lib/api";
import { getDataTable, type DataCell, type DataItem } from "@/lib/data-tables";
import { rowRefs } from "@/lib/data-view";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { artSource } from "@/lib/placeholder-art";
import { pageMetadata } from "@/lib/seo";
import { voyageSpot } from "@/lib/voyage-spots";
import type { Entity, EntityKind, Localized } from "@/types/game-data";
import { TitleMark } from "@/app/components/icons/ArtMark";
import { SharePage } from "@/app/components/share/SharePage";
import { withMessages } from "@/app/components/shell/withMessages";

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
const ZONE_MAP: Record<
  string,
  { name: string; ratio: number; station: [number, number] }
> = {
  "hexia-h83": { name: "hexia", ratio: 1006 / 966, station: [0.4291, 0.5919] },
  "season-of-snowfall-h84": {
    name: "saiji01",
    ratio: 1246 / 1020,
    station: [0.5164, 0.5683],
  },
  "taffeh-t31": { name: "tafa", ratio: 990 / 958, station: [0.3919, 0.6247] },
};
const REF_BATCH = 150;

type Row = Record<string, DataCell>;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("voyage");
  return pageMetadata("/tools/starsea-voyage", {
    title: t("pageTitle"),
    description: t("lead"),
  });
}

const LEAD_BREAK = /^[^:：·・–-]*?\s*[:：·・–-]\s*/u;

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

async function StarseaVoyagePage() {
  const [locale, t, islets, companions] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations(),
    getDataTable("islets"),
    getDataTable("voyage-companions"),
  ]);
  const read = (cell: DataCell) =>
    isLocalized(cell) ? localize(cell, locale) : "";
  const english = (cell: DataCell) =>
    isLocalized(cell) ? (cell.eng ?? "") : "";
  const list = (cell: DataCell): DataItem[] =>
    Array.isArray(cell) ? cell : [];

  const rows: Row[] = [
    ...(islets?.sections ?? []).flatMap((section) => section.rows),
    ...(companions?.sections ?? []).flatMap((section) => section.rows),
  ];
  const ids = rowRefs(rows);
  const batches: string[][] = [];
  for (let at = 0; at < ids.length; at += REF_BATCH)
    batches.push(ids.slice(at, at + REF_BATCH));
  const entities = (
    await Promise.all(
      batches.map((batch) =>
        resolveRefs(
          batch.map((id) => ({ kind: id.split(".")[0] as EntityKind, id })),
        ),
      ),
    )
  ).flat();
  const byId = new Map<string, Entity>(
    entities.map((entity) => [entity.id, entity]),
  );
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

  const skills = companions?.sections[0];
  const helpers = (
    kind: string,
  ): VoyageZone["islets"][number]["companions"] => {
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
    const column = skills?.columns.find(
      (entry) => entry.key === SKILL_FOR_KIND[kind],
    );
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
        kind: read(row.kind),
        kindKey: english(row.kind),
        id: typeof row.id === "number" ? row.id : null,
        icon: typeof row.icon === "string" ? row.icon : "",
        spot:
          voyageSpot(section.id, row.id) ??
          (typeof row.x === "number" && typeof row.y === "number"
            ? ([row.x, row.y] as [number, number])
            : null),
        unlock: read(row.unlock),
        tiers: [...english(row.tiers).matchAll(/(\d+)%/g)].map((match) =>
          Number(match[1]),
        ),
        creatures: list(row.creatures).map(thing),
        specialties: list(row.specialties).map(thing),
        skill: skillName(english(row.kind)),
        companions: helpers(english(row.kind)),
      })),
    }));
  const encounterRows =
    islets?.sections.find((section) => section.id === "encounters")?.rows ?? [];
  const sharedPrefix = commonLead(encounterRows.map((row) => read(row.islet)));
  const encounters: VoyageEncounter[] = encounterRows.map((row) => ({
    name: read(row.islet).slice(sharedPrefix.length),
    galaxy: read(row.galaxy),
    neighbors: list(row.neighbor).map(thing),
  }));

  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/tools/starsea-voyage"
        titleKey="voyage.pageTitle"
        descriptionKey="voyage.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <div className="sheet section-starsea flex flex-col gap-5 p-3.5 sm:p-[1.625rem]">
        <header>
          <p className="text-fine">
            <Link href="/tools" className="link">
              {t("nav.tools")}
            </Link>
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <TitleMark name="boat" />
            <h1 className="min-w-0">{t("voyage.title")}</h1>
            <Tag>{t("toolsPage.items.voyage.label")}</Tag>
            <SharePage title={t("voyage.title")} className="ms-auto" />
          </div>
          <p className="mt-2 max-w-measure text-small sm:text-base">
            {t("voyage.lead")}
          </p>
          <p className="mt-2 max-w-measure text-fine text-muted">
            {t("voyage.note")}
          </p>
        </header>
        {zones.length > 0 ? (
          <VoyageGuide zones={zones} encounters={encounters} />
        ) : (
          <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">
            {t("voyage.empty")}
          </p>
        )}
      </div>
    </div>
  );
}

export default withMessages(["voyage"], StarseaVoyagePage);
