import type { Metadata } from "next";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { getLocale, getTranslations } from "next-intl/server";
import { splitMemoBlocks } from "@/app/components/memos/memo-blocks";
import { JumpLink } from "@/app/components/memos/JumpLink";
import {
  MemoStory,
  type MemoStoryBlock,
} from "@/app/components/memos/MemoStory";
import {
  NeighborMemoGrid,
  type NeighborMemoTile,
} from "@/app/components/memos/NeighborMemoGrid";
import { PageData } from "@/app/components/server/PageData";
import { SharePage } from "@/app/components/share/SharePage";
import { LeafHeading } from "@/app/components/ui/LeafHeading";
import type { Locale } from "@/i18n/locales";
import { resolveRefs } from "@/lib/api";
import { getDataTable, type DataCell, type DataItem } from "@/lib/data-tables";
import { rowRefs } from "@/lib/data-view";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { pageMetadata } from "@/lib/seo";
import type { Entity, EntityKind, Localized } from "@/types/game-data";

type Row = Record<string, DataCell>;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("memosPage");
  return pageMetadata("/memos", {
    title: t("metaTitle"),
    description: t("lead"),
  });
}

function isLocalized(cell: DataCell): cell is Localized {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell);
}

function escapePattern(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export default async function MemosPage() {
  const [locale, t, table] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations("memosPage"),
    getDataTable("quests"),
  ]);
  const read = (row: Row, key: string) =>
    isLocalized(row[key]) ? localize(row[key], locale) : "";
  const english = (row: Row, key: string) =>
    isLocalized(row[key]) ? localize(row[key], "eng") : "";
  const list = (row: Row, key: string): DataItem[] =>
    Array.isArray(row[key]) ? row[key] : [];
  const section = (id: string) =>
    table?.sections.find((entry) => entry.id === id);
  const planet = section("planet-memos")?.rows ?? [];
  const neighborRows = section("neighbor-memos")?.rows ?? [];
  const features = section("feature-unlocks")?.rows ?? [];
  const entities = await resolveRefs(
    rowRefs([...planet, ...neighborRows]).map((id) => ({
      kind: id.split(".")[0] as EntityKind,
      id,
    })),
  );
  const byId = new Map<string, Entity>(
    entities.map((entity) => [entity.id, entity]),
  );
  const entityOf = (item: DataItem) =>
    item.ref ? byId.get(item.ref) : undefined;

  const featureUnlocks = features.map((row) => ({
    name: read(row, "feature"),
    unlock: read(row, "unlock"),
  }));
  const quotedIn = (title: string) =>
    new RegExp(
      `["'\u201c\u201d\u00ab\u00bb\u300c\u300d\u300e\u300f\u201e](${escapePattern(title)})["'\u201c\u201d\u00ab\u00bb\u300c\u300d\u300e\u300f]`,
    );
  const opensAt = (title: string) =>
    featureUnlocks
      .filter((feature) => title && quotedIn(title).test(feature.unlock))
      .map((feature) => feature.name);

  const neighborCollator = new Intl.Collator(locale);
  const owners = new Map<string, { entity: Entity; count: number }>();
  for (const row of neighborRows) {
    const entity = list(row, "neighbor")
      .map(entityOf)
      .find((found): found is Entity => found !== undefined);
    if (!entity) continue;
    const owner = owners.get(entity.id) ?? { entity, count: 0 };
    owner.count += 1;
    owners.set(entity.id, owner);
  }
  const tiles: NeighborMemoTile[] = [...owners.values()]
    .map(({ entity, count }) => ({
      entity,
      name: localize(entity.name, locale),
      count,
      countLabel: t("count", { count }),
      openLabel: t("openNeighbor", { name: localize(entity.name, locale) }),
    }))
    .sort((a, b) => neighborCollator.compare(a.name, b.name));

  const indexed = planet.map((row, at) => ({ row, number: at + 1 }));
  const groups = splitMemoBlocks(
    indexed,
    (entry) => read(entry.row, "unlock") !== "",
  );
  const gateNoteFor = (number: number) =>
    locale === "eng" && t.has(`gates.${number}` as never)
      ? t(`gates.${number}` as never)
      : undefined;
  const blocks: MemoStoryBlock[] = groups.map((group, at) => {
    const from =
      groups.slice(0, at).reduce((sum, earlier) => sum + earlier.length, 0) + 1;
    const to = from + group.length - 1;
    return {
      id: `memos-${from}-${to}`,
      heading: t("blockHeading", { from, to }),
      from,
      to,
      steps: group.map(({ row, number }) => {
        const title = read(row, "memo");
        const named = list(row, "neighbor")
          .map(entityOf)
          .flatMap((entity) => (entity ? [entity] : []));
        const opens = opensAt(title);
        const gate = read(row, "unlock") || undefined;
        return {
          key: english(row, "memo"),
          number,
          title,
          gate,
          gateNote: gate ? gateNoteFor(number) : undefined,
          opens:
            opens.length > 0
              ? t("opensFeature", { feature: opens.join(", ") })
              : undefined,
          neighbors: named.map((entity) => ({
            id: entity.id,
            kind: entity.kind,
            name: localize(entity.name, locale),
            href: entityHref(entity),
          })),
        };
      }),
    };
  });

  const memoNamedIn = (unlock: string) =>
    indexed
      .map(({ row, number }) => ({ number, title: read(row, "memo") }))
      .find((memo) => memo.title && quotedIn(memo.title).test(unlock));

  const labels = {
    progressTitle: t("progressTitle"),
    progressCount: t("progressCount", { done: "{done}", total: "{total}" }),
    nextUp: t("nextUp"),
    nextShort: t("nextShort", { number: "{number}", title: "{title}" }),
    nextMeta: t("nextMeta", { number: "{number}" }),
    upToHereShort: t("upToHereShort"),
    goInvalid: t("goInvalid", { total: "{total}" }),
    skipToStory: t("skipToStory"),
    jumpFiltered: t("jumpFiltered"),
    neighborOwn: t("neighborOwn", { name: "{name}" }),
    openNeighbor: t("openNeighbor", { name: "{name}" }),
    movedBack: t("movedBack", { number: "{number}" }),
    progressAll: t("progressAll"),
    clear: t("clearMarks"),
    markDone: t("markDone"),
    markedDone: t("markedDone"),
    markDoneFor: t("markDoneFor", { title: "{title}" }),
    upToHere: t("upToHere"),
    upToHereFor: t("upToHereFor", { title: "{title}" }),
    upToNumber: t("upToNumber"),
    go: t("go"),
    nextTag: t("nextTag"),
    gateBefore: t("gateBefore", { number: "{number}", note: "{note}" }),
    markedUpTo: t("markedUpTo", { number: "{number}" }),
    cleared: t("cleared"),
    undo: t("undo"),
    filterLabel: t("filterLabel"),
    filterPlaceholder: t("filterPlaceholder"),
    filterCount: t("filterCount", { count: "{count}", total: "{total}" }),
    filterEmpty: t("filterEmpty"),
    clearFilter: t("clearFilter"),
    jump: t("jump"),
    jumpOpen: t("jumpOpen"),
    jumpTitle: t("jumpTitle"),
    showMemos: t("showMemos"),
    close: t("close"),
    neighborChip: t("neighborsTitle"),
    featureChip: t("features"),
  };

  return (
    <>
      <PageData
        href="/memos"
        titleKey="memosPage.metaTitle"
        descriptionKey="memosPage.lead"
        kind="CollectionPage"
      />
      <PageBand
        tone="section-neighbors"
        title={t("title")}
        lead={t("intro", { count: planet.length })}
        actions={<SharePage title={t("title")} />}
      />
      <PageBody>
        <MemoStory
          blocks={blocks}
          labels={labels}
          neighborPages={tiles.map((tile) => ({
            name: tile.name,
            href: `${entityHref(tile.entity)}#data-quests`,
          }))}
          heading={
            <div id="planet-story" className="scroll-mt-24">
              <LeafHeading
                as="h2"
                id="planet-story-title"
                title={t("planet")}
                tone="neighbors"
                variant="article"
                count={planet.length}
              />
            </div>
          }
          features={
            <section
              id="feature-unlocks"
              aria-labelledby="feature-unlocks-title"
              className="scroll-mt-40 lg:scroll-mt-24"
            >
              <LeafHeading
                as="h2"
                id="feature-unlocks-title"
                title={t("features")}
                tone="neighbors"
                variant="article"
              />
              <ul className="grid gap-x-6 gap-y-5 sm:grid-cols-3">
                {featureUnlocks.map((feature, at) => {
                  const memo = memoNamedIn(feature.unlock);
                  return (
                    <li
                      key={at}
                      className="border-t-2 border-ink pt-3"
                    >
                      <p className="font-display text-subhead font-extrabold">
                        {feature.name}
                      </p>
                      <p className="mt-1 text-small text-muted">
                        {t("unlocksWhen")}
                      </p>
                      <p className="text-small">{feature.unlock}</p>
                      {memo && (
                        <JumpLink
                          targets={[`memo-${memo.number}`]}
                          className="link mt-1 inline-flex min-h-11 items-center text-small"
                        >
                          {t("memoLink", {
                            number: memo.number,
                            title: memo.title,
                          })}
                        </JumpLink>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          }
          neighbors={
            <section
              id="neighbor-memos"
              aria-labelledby="neighbor-memos-title"
              className="scroll-mt-40 lg:scroll-mt-24"
            >
              <LeafHeading
                as="h2"
                id="neighbor-memos-title"
                title={t("neighborsTitle")}
                tone="neighbors"
                variant="article"
                count={neighborRows.length}
                className="max-lg:mb-2! max-lg:border-b-0! max-lg:pb-0!"
              />
              <p className="mb-3 max-w-measure text-small max-lg:hidden">
                {t("neighborsLead")}
              </p>
              <NeighborMemoGrid tiles={tiles} />
            </section>
          }
        />
      </PageBody>
    </>
  );
}
