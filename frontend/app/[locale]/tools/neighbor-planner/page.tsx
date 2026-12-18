import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import {
  NeighborPlanner,
  type PlannerNeighbor,
  type PlannerRating,
  type PlannerTalent,
  type PlannerThing,
} from "@/app/components/tools/NeighborPlanner";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { resolveRefs } from "@/lib/api";
import { getDataTable, type DataCell, type DataItem } from "@/lib/data-tables";
import { rowRefs } from "@/lib/data-view";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { artSource } from "@/lib/placeholder-art";
import { pageMetadata } from "@/lib/seo";
import type { Entity, EntityKind, Localized } from "@/types/game-data";
import { TitleMark } from "@/app/components/icons/ArtMark";
import { SharePage } from "@/app/components/share/SharePage";
import { withMessages } from "@/app/components/shell/withMessages";

const SKILLS = ["mining", "woodcutting", "fishing", "bug-catching", "beachcombing", "harvesting"];
const RATING: Record<string, PlannerRating> = {
  Expert: "expert",
  Enthusiast: "enthusiast",
  Weak: "weak",
};
const REF_BATCH = 150;

type Row = Record<string, DataCell>;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("neighborPlanner");
  return pageMetadata("/tools/neighbor-planner", {
    title: t("pageTitle"),
    description: t("lead"),
  });
}

function isLocalized(cell: DataCell): cell is Localized {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell);
}

function skillKey(english: string): string {
  return english.toLowerCase().replace(/\s+/g, "-");
}

async function NeighborPlannerPage() {
  const [locale, t, planner, companions] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations(),
    getDataTable("neighbor-planner"),
    getDataTable("voyage-companions"),
  ]);
  const read = (cell: DataCell) => (isLocalized(cell) ? localize(cell, locale) : "");
  const english = (cell: DataCell) => (isLocalized(cell) ? (cell.eng ?? "") : "");
  const list = (cell: DataCell): DataItem[] => (Array.isArray(cell) ? cell : []);
  const section = (id: string) => planner?.sections.find((entry) => entry.id === id);

  const skillRows = companions?.sections[0];
  const rows: Row[] = [
    ...(planner?.sections ?? []).flatMap((entry) => entry.rows),
    ...(skillRows?.rows ?? []),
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
  const thing = (item: DataItem): PlannerThing => {
    const entity = item.ref ? byId.get(item.ref) : undefined;
    return entity
      ? { name: localize(entity.name, locale), href: entityHref(entity), art: artSource(entity) }
      : { name: localize(item.name, locale) };
  };

  const skills = SKILLS.flatMap((key) => {
    const column = skillRows?.columns.find((entry) => entry.key === key);
    return column ? [{ key, label: localize(column.label, locale) }] : [];
  });
  const ratingLabels: Partial<Record<PlannerRating, string>> = {};
  for (const row of skillRows?.rows ?? []) {
    for (const key of SKILLS) {
      const rating = RATING[english(row[key])];
      if (rating && !ratingLabels[rating]) ratingLabels[rating] = read(row[key]);
    }
  }

  const galaxyOf = new Map<string, { key: string; name: string }>();
  for (const row of section("neighbors")?.rows ?? []) {
    const ref = list(row.neighbor)[0]?.ref;
    if (ref && english(row.galaxy)) {
      galaxyOf.set(ref, { key: english(row.galaxy).toLowerCase(), name: read(row.galaxy) });
    }
  }
  const talentsOf = new Map<string, PlannerTalent[]>();
  for (const row of section("personal-talents")?.rows ?? []) {
    const ref = list(row.neighbor)[0]?.ref;
    if (!ref || typeof row.level !== "number") continue;
    const mine = talentsOf.get(ref) ?? [];
    mine.push({ level: row.level, name: read(row.talent), does: read(row.does) });
    talentsOf.set(ref, mine);
  }

  const neighbors: PlannerNeighbor[] = (skillRows?.rows ?? []).flatMap((row) => {
    const item = list(row.neighbor)[0];
    if (!item) return [];
    const ref = item.ref ?? "";
    const ratings: Partial<Record<string, PlannerRating>> = {};
    for (const key of SKILLS) {
      const rating = RATING[english(row[key])];
      if (rating) ratings[key] = rating;
    }
    return [
      {
        id: ref || localize(item.name, "eng"),
        ...thing(item),
        galaxy: galaxyOf.get(ref) ?? null,
        ratings,
        talents: (talentsOf.get(ref) ?? []).sort((a, b) => a.level - b.level),
      },
    ];
  });

  const isletsBySkill: Record<string, PlannerThing[]> = {};
  for (const row of section("islet-companions")?.rows ?? []) {
    const skill = list(row.skill)[0]?.name.eng ?? english(row.skill);
    isletsBySkill[skillKey(skill)] = list(row.islets).map(thing);
  }
  const shared: PlannerTalent[] = (section("shared-talents")?.rows ?? []).flatMap((row) =>
    typeof row.level === "number"
      ? [{ level: row.level, name: read(row.talent), does: read(row.does) }]
      : [],
  );
  const galaxies = [...new Map([...galaxyOf.values()].map((entry) => [entry.key, entry])).values()];

  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/tools/neighbor-planner"
        titleKey="neighborPlanner.pageTitle"
        descriptionKey="neighborPlanner.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <div className="sheet section-neighbors flex flex-col gap-5 p-3.5 sm:p-[1.625rem]">
        <header>
          <p className="text-fine">
            <Link href="/tools" className="link">
              {t("nav.tools")}
            </Link>
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <TitleMark name="heart" />
            <h1 className="min-w-0">{t("neighborPlanner.title")}</h1>
            <SharePage title={t("neighborPlanner.title")} className="ms-auto shrink-0" />
          </div>
          <p className="mt-2 max-w-measure text-small sm:text-base">{t("neighborPlanner.lead")}</p>
        </header>
        {neighbors.length > 0 ? (
          <NeighborPlanner
            neighbors={neighbors}
            skills={skills}
            ratingLabels={ratingLabels}
            galaxies={galaxies}
            isletsBySkill={isletsBySkill}
            shared={shared}
          />
        ) : (
          <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">{t("neighborPlanner.empty")}</p>
        )}
        <p className="text-small">
          <Link href="/data/neighbor-planner" className="link font-bold">
            {t("neighborPlanner.fullTable")}
          </Link>
        </p>
      </div>
    </div>
  );
}

export default withMessages(["neighborPlanner"], NeighborPlannerPage);
