import type { ReactNode } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { SizeBar } from "@/app/components/data/visuals/SizeBar";
import { StackedTable } from "@/app/components/data/StackedTable";
import { JumpRow, LeafHeading, LongRows } from "@/app/components/ui";
import { InfoDialog } from "@/app/components/ui/InfoDialog";
import { RulePanels, type RulePanel } from "./RulePanels";
import { pivotCodexScores } from "@/lib/codex-pivot";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { listEntities } from "@/lib/api";
import { readSizeRows, sizeScale } from "@/lib/creature-sizes";
import { getDataTable, type DataCell, type DataSection, type DataTable } from "@/lib/data-tables";
import { shownTable } from "@/lib/data-view";
import { entityHref } from "@/lib/entity-links";
import { BROWSE_LIST_ANCHOR, GALLERY_RULE_ANCHORS, rankedSizes, withNamedRefs } from "@/lib/gallery-rules";
import type { ShownCell, ShownColumn } from "@/lib/data-view";
import { loadedOrNone } from "@/lib/systems";
import { localize } from "@/lib/localize";
import type { Entity, Localized } from "@/types/game-data";

const SIZE_SECTIONS = ["fish", "insect", "critter"] as const;

async function loadTable(key: string): Promise<DataTable | null> {
  try {
    return await getDataTable(key);
  } catch {
    return null;
  }
}

function sectionsOf(table: DataTable | null, ids: readonly string[]): DataSection[] {
  return ids.flatMap((id) => table?.sections.find((section) => section.id === id) ?? []);
}

function Block({
  id,
  title,
  lead,
  info,
  aboutLabel,
  children,
}: {
  id: string;
  title: string;
  lead?: string;
  info?: string;
  aboutLabel?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-20">
      <div className="flex flex-wrap items-start gap-x-1 [&>section]:basis-full">
        <LeafHeading id={`${id}-title`} title={title} tone="gallery" variant="article" className="min-h-11 flex-1" />
        {info && aboutLabel && <InfoDialog label={aboutLabel}>{info}</InfoDialog>}
      </div>
      {lead && <p className="mb-3 max-w-measure text-small">{lead}</p>}
      <div className="flex flex-col gap-5">{children}</div>
    </section>
  );
}

function Titled({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <div>
      <h3 className="mb-2 font-display text-subhead font-extrabold">
        {title}
        {count !== undefined && <span className="ms-2 text-small font-bold text-muted tabular-nums">{count}</span>}
      </h3>
      {children}
    </div>
  );
}

function RuleTable({
  columns,
  rows,
  lang,
  limit = 5,
}: {
  columns: ShownColumn[];
  rows: ShownCell[][];
  lang: string;
  limit?: 3 | 5;
}) {
  const table = <StackedTable columns={columns} rows={rows} lang={lang} collapse={false} compact />;
  return rows.length > limit ? (
    <LongRows total={rows.length} limit={limit}>
      {table}
    </LongRows>
  ) : (
    table
  );
}

export async function GalleryJumpBar() {
  const [t, catching, sizes, omni, omnidex, drops] = await Promise.all([
    getTranslations("galleryRules"),
    loadTable("catching"),
    loadTable("creature-sizes"),
    loadTable("omni-gallery"),
    loadTable("omnidex"),
    loadTable("drops"),
  ]);
  const chips = [
    { id: BROWSE_LIST_ANCHOR, label: t("jumpBrowse") },
    ...(catching ? [{ id: GALLERY_RULE_ANCHORS.catching, label: t("jumpCatching") }] : []),
    ...(SIZE_SECTIONS.some((id) => sizes?.sections.some((section) => section.id === id))
      ? [{ id: GALLERY_RULE_ANCHORS.sizes, label: t("jumpSizes") }]
      : []),
    ...(omni ? [{ id: GALLERY_RULE_ANCHORS.omni, label: t("jumpOmni") }] : []),
    ...(omnidex ? [{ id: GALLERY_RULE_ANCHORS.omnidex, label: t("jumpRanks") }] : []),
    ...(drops ? [{ id: GALLERY_RULE_ANCHORS.drops, label: t("jumpDrops") }] : []),
  ];
  return <JumpRow label={t("jump")} chips={chips} edge="page" />;
}

export async function GalleryRules() {
  const locale = (await getLocale()) as Locale;
  const lang = HTML_LANG[locale];
  const [t, tSizes, catching, sizes, omni, omnidex, drops, critters, forage, items, currencies] = await Promise.all([
    getTranslations("galleryRules"),
    getTranslations("creatureSizes"),
    loadTable("catching"),
    loadTable("creature-sizes"),
    loadTable("omni-gallery"),
    loadTable("omnidex"),
    loadTable("drops"),
    loadedOrNone(() => listEntities("critter", { locale })),
    loadedOrNone(() => listEntities("forage", { locale })),
    loadedOrNone(() => listEntities("item", { locale })),
    loadedOrNone(() => listEntities("currency", { locale })),
  ]);
  if (!catching && !sizes && !omni && !omnidex && !drops) return null;

  const byId = new Map<string, Entity>([...critters, ...forage, ...items, ...currencies].map((entity) => [entity.id, entity]));
  const lookup = (id: string) => byId.get(id);
  const byName = new Map<string, string>(
    [...items, ...currencies].map((entity) => [(entity.name.eng ?? "").trim().toLowerCase(), entity.id]),
  );
  const critterByName = new Map<string, string>(
    critters.map((entity) => [(entity.name.eng ?? "").trim().toLowerCase(), entity.id]),
  );

  const tableFor = (
    section: DataSection,
    linkedKeys: readonly string[] = [],
    skip: readonly string[] = [],
    limit: 3 | 5 = 5,
  ) => {
    const rows = linkedKeys.length > 0 ? withNamedRefs(section.rows, linkedKeys, (name) => byName.get(name)) : section.rows;
    const columns = section.columns.filter((column) => !skip.includes(column.key));
    const shown = shownTable(columns, rows, locale, lookup);
    return <RuleTable columns={shown.columns} rows={shown.rows} lang={lang} limit={limit} />;
  };

  const titled = (section: DataSection, linkedKeys: readonly string[] = []) => (
    <Titled key={section.id} title={localize(section.title, locale)} count={section.rows.length}>
      {tableFor(section, linkedKeys)}
    </Titled>
  );

  const about = (title: string) => t("about", { title });
  const sizeTitle = (id: string) => {
    const section = sizes?.sections.find((candidate) => candidate.id === id);
    return section ? localize(section.title, locale) : id;
  };

  const sizeGroups = SIZE_SECTIONS.flatMap((id) => {
    const section = sizes?.sections.find((candidate) => candidate.id === id);
    if (!section) return [];
    const rows = rankedSizes(
      readSizeRows(
        section.rows,
        locale,
        (ref) => lookup(ref)?.icon ?? null,
        (name) => critterByName.get(name.toLowerCase()) ?? null,
      ),
    );
    return [{ section, rows, scale: sizeScale(rows) }];
  });

  const groupOf = (row: Record<string, DataCell>) =>
    typeof row.group === "string" ? row.group : localize((row.group ?? {}) as Localized, locale);
  const kinds = catching?.sections.find((section) => section.id === "creature-kinds");
  const kindGroups = kinds
    ? [...new Set(kinds.rows.map(groupOf))]
    : [];
  const fishSection = catching?.sections.find((section) => section.id === "fish");
  const catchPanels: RulePanel[] = [
    ...(fishSection
      ? [{ key: "fish", label: sizeTitle("fish"), title: localize(fishSection.title, locale), content: tableFor(fishSection, [], [], 3) }]
      : []),
    ...(kinds
      ? kindGroups.map((group, at): RulePanel => {
          const own: DataSection = {
            ...kinds,
            rows: kinds.rows.filter((row) => groupOf(row) === group),
          };
          return {
            key: at === 0 ? "insects" : at === 1 ? "shore" : `group-${at}`,
            label: at === 0 ? sizeTitle("insect") : at === 1 ? sizeTitle("critter") : group,
            title: group,
            content: tableFor(own, [], ["group"], 3),
          };
        })
      : []),
  ];
  const codex = sizes?.sections.find((section) => section.id === "codex-scores");
  const pivoted = codex ? pivotCodexScores(codex) : null;

  const sizePanels: RulePanel[] = sizeGroups.map(({ section, rows, scale }) => ({
    key: section.id,
    label: localize(section.title, locale),
    title: localize(section.title, locale),
    content: (
      <>
        <p className="mb-2 text-fine text-muted">{tSizes("scale", { max: scale })}</p>
        <LongRows total={rows.length} limit={10}>
          <ul className="rows divide-y divide-line border-y border-line">
            {rows.map((row) => {
              const entity = row.ref ? lookup(row.ref) : undefined;
              return (
                <SizeBar
                  key={row.key}
                  row={row}
                  scale={scale}
                  href={entity ? entityHref(entity) : undefined}
                  rangeLabel={row.range ? tSizes("range", { min: row.range.min, max: row.range.max }) : ""}
                  missingLabel={tSizes("missing")}
                />
              );
            })}
          </ul>
        </LongRows>
      </>
    ),
  }));

  const rankSection = (id: string) => omnidex?.sections.find((section) => section.id === id);
  const rankPanel = (key: string, id: string, label: string, linked: readonly string[] = []): RulePanel[] => {
    const section = rankSection(id);
    return section
      ? [{ key, label, title: localize(section.title, locale), content: tableFor(section, linked) }]
      : [];
  };
  const rankPanels: RulePanel[] = [
    ...rankPanel("ranks", "archivist-ranks", t("rankRanks"), ["reward"]),
    ...rankPanel("milestones", "collection-milestones", t("rankMilestones"), ["reward"]),
    ...rankPanel("badges", "badges", t("rankBadges")),
    ...rankPanel("scores", "entry-scores", t("rankScores")),
    ...rankPanel("tabs", "tabs", t("rankTabs")),
  ];

  const dropSection = (id: string) => drops?.sections.find((section) => section.id === id);
  const dropPanel = (key: string, id: string, label: string): RulePanel[] => {
    const section = dropSection(id);
    return section ? [{ key, label, title: localize(section.title, locale), content: tableFor(section) }] : [];
  };
  const dropPanels: RulePanel[] = [
    ...dropPanel("deposits", "stone-deposits", t("dropDeposits")),
    ...dropPanel("ground", "ground-objects", t("dropGround")),
    ...dropPanel("trees", "tree-shaking", t("dropTrees")),
  ];

  const introOf = (table: DataTable) => localize(table.intro ?? {}, locale) || undefined;

  return (
    <div className="container-page pt-6 pb-10">
      <div className="section-gallery flex flex-col gap-7 border-t-2 border-ink pt-8 sm:gap-9">
        {catching && (
          <Block
            id={GALLERY_RULE_ANCHORS.catching}
            title={t("catching")}
            info={introOf(catching)}
            aboutLabel={about(t("catching"))}
          >
            <div className="flex flex-col gap-4">
              {sectionsOf(catching, ["star-ratings", "show-off-pose"]).map((section) => titled(section))}
            </div>
            {catchPanels.length > 0 && <RulePanels param="catch" legend={t("catchLegend")} panels={catchPanels} />}
            {pivoted && titled(pivoted)}
          </Block>
        )}
        {sizePanels.length > 0 && (
          <Block id={GALLERY_RULE_ANCHORS.sizes} title={t("sizes")} lead={t("sizesLead")}>
            <RulePanels param="sizes" legend={t("sizesLegend")} panels={sizePanels} />
          </Block>
        )}
        {omni && (
          <Block
            id={GALLERY_RULE_ANCHORS.omni}
            title={t("omni")}
            lead={t("omniTriangle")}
            info={introOf(omni)}
            aboutLabel={about(t("omni"))}
          >
            {omni.sections.map((section) => titled(section))}
          </Block>
        )}
        {rankPanels.length > 0 && omnidex && (
          <Block
            id={GALLERY_RULE_ANCHORS.omnidex}
            title={t("omnidex")}
            info={introOf(omnidex)}
            aboutLabel={about(t("omnidex"))}
          >
            <RulePanels param="ranks" legend={t("ranksLegend")} panels={rankPanels} />
          </Block>
        )}
        {dropPanels.length > 0 && drops && (
          <Block
            id={GALLERY_RULE_ANCHORS.drops}
            title={t("drops")}
            info={introOf(drops)}
            aboutLabel={about(t("drops"))}
          >
            <RulePanels param="drops" legend={t("dropsLegend")} panels={dropPanels} />
            <p className="max-w-measure text-small">{t("dropsNote")}</p>
          </Block>
        )}
      </div>
    </div>
  );
}
