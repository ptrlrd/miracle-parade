import type { CSSProperties, ReactNode } from "react";
import { Sprout } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import {
  items,
  label,
  listed,
  PartHeading,
  PartTable,
  text,
  type ItemsContext,
  type PartGroup,
  type Row,
} from "@/app/components/entity/data-sections";
import { IconTile, JumpRow } from "@/app/components/ui";
import { RowLimit } from "@/app/components/ui/RowLimit";
import { Link } from "@/i18n/navigation";
import { BROWSE_LIST_ANCHOR } from "@/lib/gallery-rules";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import type { DataSection } from "@/lib/data-tables";
import { HaggleToggle } from "./HaggleToggle";
import { HouseRequestTable, neighborsWithHouseRequest } from "./HouseRequestTable";
import { loadNeighborTables, type NeighborTables } from "./neighbor-tables";

const TABLES = [
  "friendship",
  "neighbor-planner",
  "luca-fruits",
  "neighbor-homes",
  "neighbor-services",
  "reactions",
  "letters",
] as const;

const ROWS_SHOWN = 8;
const TAGS_SHOWN = 12;
const TILES_SHOWN = 12;

const TONE = {
  "--accent": "var(--neighbors-deep)",
  "--accent-text": "var(--neighbors-text)",
} as CSSProperties;

function Section({
  id,
  headingId,
  aliases = [],
  title,
  children,
}: {
  id: string;
  headingId?: string;
  aliases?: string[];
  title: string;
  children: ReactNode;
}) {
  const body = (
    <section id={id} aria-labelledby={headingId ?? `${id}-title`} className="scroll-mt-28">
      <h2 id={headingId ?? `${id}-title`} className="mb-2 scroll-mt-28 font-display text-headline font-extrabold">
        {title}
      </h2>
      {children}
    </section>
  );
  return aliases.reduce(
    (inner, alias) => (
      <div id={alias} className="scroll-mt-28">
        {inner}
      </div>
    ),
    body,
  );
}

function joined(texts: string[]): string {
  return texts.filter(Boolean).join(" · ");
}

function bondRows(data: NeighborTables, locale: Locale, levelLabel: (level: number) => string): ReactNode[][] {
  const favor = data.section("friendship", "favor-levels");
  const shared = data.section("neighbor-planner", "shared-talents");
  if (!favor) return [];
  const talents = new Map<number, Row>();
  for (const row of shared?.rows ?? []) if (typeof row.level === "number") talents.set(row.level, row);
  return favor.rows.map((row) => {
    const level = typeof row.level === "number" ? row.level : 0;
    const talent = talents.get(level);
    return [
      levelLabel(level),
      <>
        <span className="font-bold">{text(row, "stage", locale)}</span>
        {text(row, "tier", locale) && <span className="ms-2 text-fine text-muted sm:ms-0 sm:block">{text(row, "tier", locale)}</span>}
      </>,
      talent ? (
        <>
          <span className="font-bold">{text(talent, "talent", locale)}</span>
          <span className="ms-2 text-fine text-muted sm:ms-0 sm:block">{text(talent, "does", locale)}</span>
        </>
      ) : (
        text(row, "unlocks", locale)
      ),
    ];
  });
}

function FruitTiles({
  section,
  ctx,
  showAll,
  showFewer,
}: {
  section: DataSection;
  ctx: ItemsContext;
  showAll: string;
  showFewer: string;
}) {
  const tiles = section.rows.map((row, at) => {
    const neighbor = items(row, "neighbor")[0];
    const entity = neighbor?.ref ? ctx.lookup(neighbor.ref) : undefined;
    const body = (
      <>
        <span className="flex size-12 flex-none items-center justify-center rounded-[0.875rem] border-[3px] border-line bg-tile-green text-ink">
          {entity ? <IconTile entity={entity} size="md" /> : <Sprout aria-hidden className="size-6" />}
        </span>
        <span className="flex min-w-0 flex-col text-left">
          <span className="hyphens-auto text-small leading-tight font-bold break-words">{text(row, "fruit", ctx.locale)}</span>
          <span className="hyphens-auto text-fine leading-tight text-muted break-words">{text(row, "effect", ctx.locale)}</span>
        </span>
      </>
    );
    const shared = "flex min-h-[4.5rem] w-full items-center gap-2 rounded-ctl bg-ground-deep p-2";
    return (
      <li key={at} className="min-w-0" {...(at >= TILES_SHOWN ? { "data-extra": "" } : {})}>
        {entity ? (
          <Link href={entityHref(entity)} className={`${shared} hover:bg-peach`}>
            {body}
          </Link>
        ) : (
          <div className={shared}>{body}</div>
        )}
      </li>
    );
  });
  const list = <ul className="grid grid-cols-2 gap-2 lg:grid-cols-3">{tiles}</ul>;
  return tiles.length > TILES_SHOWN ? (
    <RowLimit total={tiles.length} showAll={showAll} showFewer={showFewer}>
      {list}
    </RowLimit>
  ) : (
    list
  );
}

function TagLine({ title, rows, locale, showAll, showFewer }: { title: string; rows: Row[]; locale: Locale; showAll: string; showFewer: string }) {
  const list = (
    <ul className="flex flex-wrap gap-2">
      {rows.map((row, at) => (
        <li
          key={at}
          {...(at >= TAGS_SHOWN ? { "data-extra": "" } : {})}
          className="inline-flex min-h-8 items-center gap-1.5 rounded-tag bg-chip px-2.5 text-fine font-bold"
        >
          {text(row, "reaction", locale)}
          <span className="font-normal text-muted">{text(row, "kind", locale)}</span>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="mt-4">
      <h3 className="mb-2 text-fine font-extrabold text-(--accent-text)">{title}</h3>
      {rows.length > TAGS_SHOWN ? (
        <RowLimit total={rows.length} showAll={showAll} showFewer={showFewer}>
          {list}
        </RowLimit>
      ) : (
        list
      )}
    </div>
  );
}

export async function NeighborJumpBar() {
  const [locale, t, root] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations("neighborRules"),
    getTranslations("nav"),
  ]);
  const [data, houses] = await Promise.all([loadNeighborTables(locale, TABLES), neighborsWithHouseRequest()]);
  const chips = [
    { id: BROWSE_LIST_ANCHOR, label: root("neighbors") },
    ...(data.section("friendship", "favor-levels") ? [{ id: "bond-levels", label: t("bond") }] : []),
    ...(houses.length > 0 ? [{ id: "house-requests", label: t("homeRequests") }] : []),
    { id: "services", label: t("services") },
    ...(data.table("reactions") ? [{ id: "reactions", label: t("reactions") }] : []),
    ...(data.section("letters", "from-others") ? [{ id: "letters", label: t("jumpLetters") }] : []),
  ];
  return <JumpRow label={t("jump")} chips={chips} edge="page" />;
}

export async function NeighborRules() {
  const [locale, t, common, planner, memos] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations("neighborRules"),
    getTranslations("common"),
    getTranslations("neighborPlanner"),
    getTranslations("memosPage"),
  ]);
  const [data, houses] = await Promise.all([loadNeighborTables(locale, TABLES), neighborsWithHouseRequest()]);
  const { ctx } = data;
  const favor = data.section("friendship", "favor-levels");
  const fruits = data.section("luca-fruits", "fruits");
  const stars = data.section("neighbor-homes", "star-rewards");
  const buying = data.section("neighbor-services", "haggling-buying");
  const selling = data.section("neighbor-services", "haggling-selling");
  const reactions = data.table("reactions");
  const keepsakes = data.section("reactions", "neighbor-keepsakes");
  const emotes = (reactions?.sections ?? []).filter((section) => section.id !== "neighbor-keepsakes");
  const others = data.section("letters", "from-others");
  const showAllTable = (count: number) => common("showAllRows", { count });
  const number = new Intl.NumberFormat(HTML_LANG[locale]);
  const fruitsTitle = fruits ? localize(fruits.title, locale) : "";

  const ladder: (ReactNode[] | PartGroup)[] = [];
  if (stars) {
    const seen = new Set<string>();
    for (const row of stars.rows) {
      const group = text(row, "ladder", locale);
      if (!seen.has(group)) {
        seen.add(group);
        ladder.push({ group });
      }
      const count = typeof row.stars === "number" ? row.stars : 0;
      ladder.push([
        t("starCount", { count }),
        typeof row.satisfaction === "number" ? number.format(row.satisfaction) : null,
        listed(items(row, "reward"), ctx, true),
      ]);
    }
  }

  const haggle = (section: DataSection | null) => {
    if (!section) return null;
    const rows: (ReactNode[] | PartGroup)[] = [];
    let last = "";
    for (const row of section.rows) {
      const bracket = text(row, "bond", locale);
      if (bracket !== last) {
        last = bracket;
        rows.push({ group: bracket });
      }
      rows.push([
        <>
          <span className="sm:hidden">{label(section.columns, "round", locale)} </span>
          {typeof row.round === "number" ? number.format(row.round) : null}
        </>,
        ...["price", "next"].map((key) => (typeof row[key] === "number" ? number.format(row[key] as number) : null)),
      ]);
    }
    return {
      title: localize(section.title, locale),
      table: (
        <PartTable
          columns={["round", "price", "next"].map((key) => ({ label: label(section.columns, key, locale), number: true }))}
          dense
          rows={rows}
          limit={ROWS_SHOWN}
          showAll={showAllTable(section.rows.length)}
        />
      ),
    };
  };
  const sides = [
    { value: "buying", label: t("haggleBuying"), side: haggle(buying) },
    { value: "selling", label: t("haggleSelling"), side: haggle(selling) },
  ].flatMap(({ value, label: name, side }) => (side ? [{ value, label: name, ...side }] : []));

  return (
    <div className="mt-4 flex flex-col gap-10" style={TONE}>
      {favor && (
        <Section id="bond-levels" aliases={["friendship", "shared-talents"]} title={t("bond")}>
          <PartTable
            columns={[
              { label: label(favor.columns, "level", locale) },
              { label: label(favor.columns, "stage", locale), bare: true },
              { label: label(favor.columns, "unlocks", locale), bare: true, wide: true },
            ]}
            dense
            rows={bondRows(data, locale, (level) => planner("level", { level }))}
            limit={ROWS_SHOWN}
            showAll={showAllTable(favor.rows.length)}
          />
          <Link href="/memos" className="link mt-1 inline-flex min-h-11 items-center">
            {t("memosLink")}
          </Link>
          <p className="text-fine text-muted">{memos("keepsProgress")}</p>
        </Section>
      )}
      {fruits && (
        <Section id="luca-fruits" title={fruitsTitle}>
          <FruitTiles section={fruits} ctx={ctx} showAll={t("showAll", { count: fruits.rows.length })} showFewer={t("showFewer")} />
        </Section>
      )}
      {houses.length > 0 && (
        <Section id="house-requests" headingId="setup-requests" aliases={["homi-decor"]} title={t("homeRequests")}>
          <p className="mb-3 max-w-measure text-small">{t("houseRequestsLead")}</p>
          <HouseRequestTable neighbors={houses} />
          {stars && (
            <div className="mt-5">
              <PartHeading>{localize(stars.title, locale)}</PartHeading>
              <PartTable
                columns={["stars", "satisfaction", "reward"].map((key) => ({ label: label(stars.columns, key, locale) }))}
                dense
                rows={ladder}
              />
            </div>
          )}
        </Section>
      )}
      <Section id="services" title={t("services")}>
        {sides.length > 0 && <HaggleToggle legend={t("haggleLegend")} sides={sides} />}
      </Section>
      {reactions && (
        <Section id="reactions" aliases={["keepsakes"]} title={t("keepsakesReactions")}>
          <p className="mb-3 max-w-measure text-small">{localize(reactions.intro ?? reactions.title, locale)}</p>
          {keepsakes && (
            <PartTable
              columns={[
                { label: label(keepsakes.columns, "reaction", locale) },
                { label: label(keepsakes.columns, "from", locale), bare: true },
                { label: label(keepsakes.columns, "stage", locale), bare: true, wide: true },
              ]}
              dense
              rows={keepsakes.rows.map((row) => [
                <>
                  {text(row, "reaction", locale)}
                  <span className="ms-2 text-fine font-normal text-muted sm:ms-0 sm:block">{text(row, "kind", locale)}</span>
                </>,
                listed(items(row, "from"), ctx),
                joined([
                  typeof row.stage === "number" ? `${label(keepsakes.columns, "stage", locale)} ${row.stage}` : "",
                  items(row, "cost")
                    .map((cost) => `${cost.qty !== undefined ? `${number.format(cost.qty)} ` : ""}${localize(cost.name, locale)}`)
                    .join(", "),
                ]),
              ])}
              limit={ROWS_SHOWN}
              showAll={showAllTable(keepsakes.rows.length)}
            />
          )}
          {emotes.map((section) => (
            <TagLine
              key={section.id}
              title={localize(section.title, locale)}
              rows={section.rows}
              locale={locale}
              showAll={t("showAll", { count: section.rows.length })}
              showFewer={t("showFewer")}
            />
          ))}
        </Section>
      )}
      {others && (
        <Section id="letters" title={t("letters")}>
          <PartTable
            columns={["subject", "from", "when", "gift"].map((key) => ({ label: label(others.columns, key, locale), wide: key === "subject" || key === "gift" }))}
            dense
            rows={others.rows.map((row) => [
              text(row, "subject", locale),
              text(row, "from", locale),
              text(row, "when", locale),
              listed(items(row, "gift"), ctx, true),
            ])}
            limit={ROWS_SHOWN}
            showAll={showAllTable(others.rows.length)}
          />
        </Section>
      )}
    </div>
  );
}
