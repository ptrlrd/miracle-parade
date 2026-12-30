import { Fragment, type CSSProperties, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { windowsOf } from "@/lib/routine-now";
import { MoreRows } from "./MoreRows";
import { RowLimit } from "@/app/components/ui/RowLimit";
import { Reveal } from "@/app/components/entity/Reveal";
import { ScrollFade } from "@/app/components/ui/ScrollFade";
import { AchievementList } from "@/app/components/achievements/AchievementList";
import { Link } from "@/i18n/navigation";
import { achievementAnchor, groupAchievements } from "@/lib/achievements";
import { isPair, phoneLead } from "@/lib/table-rows";
import type { Locale } from "@/i18n/locales";
import { type DataCell, type DataColumn, type DataItem, type DataMention } from "@/lib/data-tables";
import { isRetiredTable, tableHref, tableSectionHref } from "@/lib/table-href";
import { clothingNumber, studioHref } from "@/lib/character";
import { entityHref } from "@/lib/entity-links";
import { FlowerBreedingBlock } from "@/app/components/entity/FlowerBreedingBlock";
import { FlowerDyeBlock } from "@/app/components/entity/FlowerDyeBlock";
import { flowerDye } from "@/lib/flower-dye";
import { isletPage, rowIsletName } from "@/lib/islets";
import { requestSubjects } from "@/lib/item-finder";
import { inEnglish, localize } from "@/lib/localize";
import { setPage } from "@/lib/sets";
import { DOUGH_ICON } from "@/lib/site";
import type { Entity, Localized } from "@/types/game-data";

export type Row = Record<string, DataCell>;

export interface DataPartContext {
  entity: Entity;
  locale: Locale;
  lookup: (id: string) => Entity | undefined;
  named?: (englishName: string) => Entity | undefined;
  sets?: readonly Entity[];
  islets?: readonly Entity[];
  number: Intl.NumberFormat;
  words: {
    anyTime: string;
    chapter: (n: number) => string;
    seeSet: string;
    everyActivity: string;
    memoCount: (count: number) => string;
    showAnswer: string;
    memosLink: (planet: boolean) => string;
    favoredBy: (color: string) => string;
    greenmarket: string;
    range: (low: string, high: string) => string;
  };
  radiant?: Row[];
  request?: { hrefOf: (row: Row) => string | null; body: ReactNode };
}

const LIST_ROWS = 8;
const FLOWER_BREEDING_TABLE = "flower-breeding";
const FLOWER_COLUMNS = ["colour", "result", "parentA", "parentB"] as const;
const WORD_ROWS = 12;

function isLocalized(cell: DataCell): cell is Localized {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell);
}

export function text(row: Row, key: string, locale: Locale): string {
  const cell = row[key];
  if (typeof cell === "string") return cell;
  if (typeof cell === "number") return String(cell);
  return isLocalized(cell) ? localize(cell, locale) : "";
}

export function figure(row: Row, key: string): number | null {
  const cell = row[key];
  return typeof cell === "number" ? cell : null;
}

export function items(row: Row, key: string): DataItem[] {
  const cell = row[key];
  return Array.isArray(cell) ? cell : [];
}

export function label(columns: DataColumn[], key: string, locale: Locale): string {
  const column = columns.find((candidate) => candidate.key === key);
  return column ? localize(column.label, locale) : "";
}

function grouped<T>(rows: T[], keyOf: (row: T) => string): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const key = keyOf(row);
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups];
}

export type ItemsContext = Pick<DataPartContext, "lookup" | "locale" | "number">;

export function Items({
  list,
  ctx,
  everyQty = false,
}: {
  list: DataItem[];
  ctx: ItemsContext;
  everyQty?: boolean;
}) {
  return (
    <span className="min-w-0">
      {list.map((item, at) => {
        const entity = item.ref ? ctx.lookup(item.ref) : undefined;
        const name = entity
          ? localize(entity.name, ctx.locale)
          : localize(item.name, ctx.locale);
        return (
          <span key={at} className="mr-2 inline-flex max-w-full items-center last:mr-0">
            {entity?.icon && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={entity.icon}
                alt=""
                loading="lazy"
                decoding="async"
                className="mr-1 inline-block size-5 shrink-0 object-contain"
              />
            )}
            {entity ? (
              <Link href={entityHref(entity)} className="link tap">
                {name}
              </Link>
            ) : (
              name
            )}
            {item.qty !== undefined && (everyQty || item.qty !== 1) && (
              <span className="ml-1 whitespace-nowrap text-muted tabular-nums">
                ×{ctx.number.format(item.qty)}
              </span>
            )}
            {at < list.length - 1 && <span className="text-muted">,</span>}
          </span>
        );
      })}
    </span>
  );
}

export function PartHeading({ children }: { children: ReactNode }) {
  return (
    <h3 className="mt-5 mb-1.5 font-display text-[1.0625rem] font-extrabold first:mt-0">
      {children}
    </h3>
  );
}

function Label({ children }: { children: ReactNode }) {
  return (
    <h4 className="mt-3 mb-1 text-fine font-extrabold text-(--accent-text) first:mt-0">
      {children}
    </h4>
  );
}

export function Words({ children }: { children: ReactNode }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 font-bold">{children}</ul>
  );
}

interface PartColumn {
  label: string;
  show?: ReactNode;
  number?: boolean;
  bare?: boolean;
  wide?: boolean;
  half?: boolean;
  unit?: (value: string) => string;
}

export interface PartGroup {
  group: ReactNode;
}

function shownRows(rows: (ReactNode[] | PartGroup)[], limit: number | undefined): boolean[] {
  let seen = 0;
  const extra = rows.map((row) => {
    if ("group" in row) return false;
    seen += 1;
    return limit !== undefined && seen > limit;
  });
  return extra.map((flag, at) => {
    if (!("group" in rows[at])) return flag;
    const next = rows.slice(at + 1).findIndex((row) => !("group" in row));
    return next >= 0 && extra[at + 1 + next];
  });
}

export function PartTable({
  columns,
  rows,
  limit,
  showAll,
  showFewer,
  dense = false,
}: {
  columns: PartColumn[];
  rows: (ReactNode[] | PartGroup)[];
  limit?: number;
  showAll?: string;
  showFewer?: string;
  dense?: boolean;
}) {
  const headed = columns.some((column) => column.label);
  const pair = isPair(columns.length);
  const extra = shownRows(rows, limit);
  const count = rows.filter((row) => !("group" in row)).length;
  const table = (
    <div className="overflow-hidden rounded-ctl border-2 border-line bg-paper">
      <ScrollFade className="sm:overflow-x-auto">
      <table className="w-full border-collapse text-small max-sm:block" {...(pair ? { "data-pair": "" } : {})}>
        {headed && (
          <thead className="max-sm:sr-only">
            <tr className="bg-panel text-left">
              {columns.map((column, at) => (
                <th
                  key={at}
                  scope="col"
                  className={`px-3 py-2 align-bottom font-display leading-tight font-extrabold text-balance ${column.number ? "min-w-[3.5rem] text-right" : "min-w-[5.5rem]"}`}
                >
                  {column.show ?? column.label}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody className="max-sm:block">
          {rows.map((row, index) =>
            "group" in row ? (
              <tr key={index} {...(extra[index] ? { "data-extra": "" } : {})} className="border-t border-line bg-panel first:border-t-0 max-sm:block">
                <th scope="colgroup" colSpan={columns.length} className="px-3 py-2 text-left font-display text-fine font-extrabold max-sm:block">
                  {row.group}
                </th>
              </tr>
            ) : (
            <tr
              key={index}
              {...(extra[index] ? { "data-extra": "" } : {})}
              className={`border-t border-line align-top first:border-t-0 ${pair ? "max-sm:flex max-sm:min-h-12 max-sm:items-baseline max-sm:gap-x-3 max-sm:px-3 max-sm:py-3" : dense ? "max-sm:flex max-sm:flex-wrap max-sm:items-baseline max-sm:gap-x-3 max-sm:px-3 max-sm:py-2" : "max-sm:block max-sm:px-3 max-sm:py-2.5"}`}
            >
              {row.map((cell, at) => {
                const column = columns[at];
                const empty = cell === null || cell === undefined || cell === "";
                const Cell = at === 0 ? "th" : "td";
                const lead = at === 0 ? phoneLead(cell, column.label, column.unit) : null;
                return (
                  <Cell
                    key={at}
                    scope={at === 0 ? "row" : undefined}
                    data-label={column.label}
                    className={`px-3 py-2 text-left max-sm:px-0 ${dense ? "max-sm:py-0" : "max-sm:py-1"} ${column.number ? "tabular-nums sm:text-right" : ""} ${
                      pair
                        ? at === 0
                          ? `font-bold max-sm:block max-sm:shrink-0 max-sm:py-0 ${lead !== null ? (column.unit ? "max-sm:w-16 max-sm:tabular-nums" : "max-sm:max-w-[45%] max-sm:tabular-nums") : "max-sm:max-w-[40%]"}`
                          : "font-normal max-sm:block max-sm:min-w-0 max-sm:flex-1 max-sm:py-0"
                        : dense
                        ? `${column.wide ? "max-sm:basis-full" : column.half ? "max-sm:min-w-0 max-sm:basis-[calc(50%-0.375rem)]" : ""} ${at === 0 ? "font-bold max-sm:block max-sm:py-0" : empty ? "font-normal max-sm:hidden" : column.label && !column.bare ? "font-normal max-sm:block max-sm:py-0 max-sm:before:me-1.5 max-sm:before:text-fine max-sm:before:font-extrabold max-sm:before:text-muted max-sm:before:content-[attr(data-label)]" : "font-normal max-sm:block max-sm:py-0"}`
                        : at === 0
                          ? "font-bold max-sm:block max-sm:text-base"
                          : empty
                            ? "font-normal max-sm:hidden"
                            : column.label && !column.bare
                              ? "font-normal max-sm:grid max-sm:grid-cols-[6.5rem_minmax(0,1fr)] max-sm:gap-x-3 max-sm:before:text-fine max-sm:before:font-extrabold max-sm:before:text-muted max-sm:before:content-[attr(data-label)]"
                              : "font-normal max-sm:block"
                    }`}
                  >
                    {empty ? (
                      <span className="text-muted">–</span>
                    ) : lead !== null ? (
                      <>
                        <span className="sm:hidden">{lead}</span>
                        <span className="max-sm:hidden">{cell}</span>
                      </>
                    ) : (
                      cell
                    )}
                  </Cell>
                );
              })}
            </tr>
            ),
          )}
        </tbody>
      </table>
      </ScrollFade>
    </div>
  );
  return limit !== undefined && count > limit ? (
    <RowLimit total={count} showAll={showAll} showFewer={showFewer}>
      {table}
    </RowLimit>
  ) : (
    table
  );
}

export function listed(list: DataItem[], ctx: ItemsContext, everyQty = false): ReactNode {
  return list.length > 0 ? <Items list={list} ctx={ctx} everyQty={everyQty} /> : null;
}

const ROUTINE_COLUMNS = ["activity", "hours", "likes", "avoids", "early", "close"];

function Routine({
  mention,
  ctx,
}: {
  mention: DataMention;
  ctx: DataPartContext;
}) {
  const { locale } = ctx;
  const columns = mention.section.columns;
  const rows = mention.rows.map((row) => ({
    row,
    windows: windowsOf(text(row, "hours", "eng" as Locale)),
  }));
  const timed = rows.filter((entry) => entry.windows.length > 0);
  const free = rows.filter((entry) => entry.windows.length === 0);
  const usual = free.length > 0 ? text(free[0].row, "close", locale) : "";
  const weather = grouped(
    mention.rows.filter((row) => text(row, "avoids", locale)),
    (row) => text(row, "avoids", locale),
  ).slice(0, 3);
  return (
    <>
      {timed.length > 0 && (
        <div>
          <div
            aria-hidden
            className="ml-[7.75rem] flex justify-between text-micro font-extrabold text-muted tabular-nums"
          >
            {["00", "06", "12", "18", "24"].map((hour) => (
              <span key={hour}>{hour}</span>
            ))}
          </div>
          <ul>
            {timed.map(({ row, windows }, at) => (
              <li
                key={at}
                className="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-3 py-1"
              >
                <span className="font-bold leading-tight">
                  {text(row, "activity", locale)}
                </span>
                <span className="relative block h-2 rounded-ctl bg-panel">
                  <span className="sr-only">{text(row, "hours", locale)}</span>
                  {windows.map(([from, to], n) => (
                    <span
                      key={n}
                      aria-hidden
                      className="absolute top-0 h-2 rounded-ctl bg-(--accent)"
                      style={{
                        left: `${(from / 24) * 100}%`,
                        width: `${((to - from) / 24) * 100}%`,
                      }}
                    />
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {free.length > 0 && (
        <>
          <PartHeading>{ctx.words.anyTime}</PartHeading>
          <Words>
            {free.slice(0, WORD_ROWS).map(({ row }, at) => {
              const often = text(row, "close", locale);
              return (
                <li key={at}>
                  {text(row, "activity", locale)}
                  {often !== usual && (
                    <span className="ml-1.5 font-normal text-muted">
                      {often.toLowerCase()}
                    </span>
                  )}
                </li>
              );
            })}
          </Words>
        </>
      )}
      {weather.length > 0 && (
        <>
          <PartHeading>{label(columns, "avoids", locale)}</PartHeading>
          <ul className="flex flex-col gap-1">
            {weather.map(([sky, list]) => (
              <li key={sky}>
                <span className="font-bold">{sky}</span>
                <span className="text-muted">
                  {" · "}
                  {list.map((row) => text(row, "activity", locale)).join(", ")}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <Reveal summary={ctx.words.everyActivity} className="mt-2">
        <PartTable
          columns={ROUTINE_COLUMNS.map((key) => ({ label: label(columns, key, locale) }))}
          rows={mention.rows.map((row) => ROUTINE_COLUMNS.map((key) => text(row, key, locale)))}
        />
      </Reveal>
    </>
  );
}

function Letters({
  mention,
  ctx,
}: {
  mention: DataMention;
  ctx: DataPartContext;
}) {
  const { locale } = ctx;
  const columns = mention.section.columns;
  return (
    <PartTable
      columns={["when", "subject", "gift"].map((key) => ({ label: label(columns, key, locale) }))}
      rows={mention.rows.map((row) => [
        text(row, "when", locale),
        text(row, "subject", locale),
        listed(items(row, "gift"), ctx),
      ])}
    />
  );
}

function Stories({
  mention,
  ctx,
}: {
  mention: DataMention;
  ctx: DataPartContext;
}) {
  const { locale } = ctx;
  const columns = mention.section.columns;
  return (
    <PartTable
      columns={["title", "chapter", "unlock", "reward"].map((key) => ({
        label: label(columns, key, locale),
      }))}
      rows={mention.rows.map((row) => [
        text(row, "title", locale),
        ctx.words.chapter(figure(row, "chapter") ?? 0),
        text(row, "unlock", locale),
        listed(items(row, "reward"), ctx),
      ])}
    />
  );
}

function CoBuild({
  mention,
  ctx,
}: {
  mention: DataMention;
  ctx: DataPartContext;
}) {
  const { locale } = ctx;
  const columns = mention.section.columns;
  return (
    <PartTable
      columns={[
        { label: label(columns, "action", locale) },
        { label: label(columns, "house", locale), number: true },
        { label: label(columns, "step", locale), number: true },
        { label: label(columns, "cost", locale) },
      ]}
      rows={mention.rows.map((row) => [
        text(row, "action", locale),
        figure(row, "house") === null ? null : ctx.number.format(figure(row, "house") ?? 0),
        figure(row, "step") === null ? null : ctx.number.format(figure(row, "step") ?? 0),
        listed(items(row, "cost"), ctx),
      ])}
    />
  );
}

function SizeRange({
  mention,
  ctx,
}: {
  mention: DataMention;
  ctx: DataPartContext;
}) {
  const row = mention.rows[0];
  const [low, high] = [figure(row, "min"), figure(row, "max")];
  if (low === null || high === null) return null;
  return (
    <p className="font-display text-headline font-extrabold tabular-nums">
      {ctx.number.format(low)} – {ctx.number.format(high)}
    </p>
  );
}

function IsletNames({
  mention,
  ctx,
}: {
  mention: DataMention;
  ctx: DataPartContext;
}) {
  const { locale } = ctx;
  const unlockOf = (row: Row) => {
    const unlock = text(row, "unlock", locale);
    return locale === "eng" ? unlock.replace(/(?<=\S\s)Islets\b/g, "islets") : unlock;
  };
  const counts = grouped(mention.rows, unlockOf);
  const usual = counts.sort((a, b) => b[1].length - a[1].length)[0]?.[0];
  const notes = counts.map(([unlock]) => unlock).filter((unlock) => unlock && unlock !== usual);
  const mark = (unlock: string) => "*".repeat(notes.indexOf(unlock) + 1);
  return (
    <>
      <Words>
        {mention.rows.map((row, at) => {
          const unlock = unlockOf(row);
          const page = isletPage(ctx.islets ?? [], rowIsletName(row));
          return (
            <li key={at}>
              {page ? (
                <Link href={entityHref(page)} className="link tap">
                  {text(row, "islet", locale)}
                </Link>
              ) : (
                text(row, "islet", locale)
              )}
              {notes.includes(unlock) && (
                <span className="ml-0.5 font-extrabold text-muted" title={unlock}>
                  {mark(unlock)}
                </span>
              )}
            </li>
          );
        })}
      </Words>
      {notes.map((unlock) => (
        <p key={unlock} className="mt-1.5 text-fine text-muted">
          <span aria-hidden className="mr-1 font-extrabold">
            {mark(unlock)}
          </span>
          {unlock}
        </p>
      ))}
    </>
  );
}

function DesignRequests({
  mention,
  ctx,
}: {
  mention: DataMention;
  ctx: DataPartContext;
}) {
  const { locale } = ctx;
  const columns = mention.section.columns;
  const stars = [1, 2, 3, 4, 5].filter((count) =>
    mention.rows.some((row) => figure(row, `s${count}`) !== null),
  );
  return (
    <PartTable
      columns={[
        { label: label(columns, "request", locale) },
        { label: label(columns, "number", locale), number: true },
        { label: label(columns, "opens", locale) },
        ...stars.map((count) => ({
          label: label(columns, `s${count}`, locale),
          show: (
            <>
              <span aria-hidden>{count}★</span>
              <span className="sr-only">{label(columns, `s${count}`, locale)}</span>
            </>
          ),
          number: true,
        })),
      ]}
      rows={mention.rows.map((row) => [
        text(row, "request", locale),
        figure(row, "number") === null ? null : ctx.number.format(figure(row, "number") ?? 0),
        text(row, "opens", locale),
        ...stars.map((count) => {
          const need = figure(row, `s${count}`);
          return need === null ? null : ctx.number.format(need);
        }),
      ])}
    />
  );
}

function RequestedFurniture({
  mention,
  ctx,
}: {
  mention: DataMention;
  ctx: DataPartContext;
}) {
  const { locale } = ctx;
  const columns = mention.section.columns;
  const homes = grouped(mention.rows, (row) => text(row, "request", locale));
  return (
    <>
      {homes.map(([home, rows]) => (
        <div key={home} className="mt-3 first:mt-0">
          <Label>{home}</Label>
          <PartTable
            columns={[
              { label: label(columns, "furniture", locale) },
              { label: label(columns, "group", locale) },
              { label: label(columns, "bonus", locale), number: true },
            ]}
            rows={rows.map((row) => [
              listed(items(row, "furniture"), ctx, true),
              text(row, "group", locale),
              figure(row, "bonus") === null ? null : `+${ctx.number.format(figure(row, "bonus") ?? 0)}`,
            ])}
          />
        </div>
      ))}
    </>
  );
}

function BondMemos({ mention, ctx }: { mention: DataMention; ctx: DataPartContext }) {
  const { locale } = ctx;
  const planner = useTranslations("neighborPlanner");
  const columns = mention.section.columns;
  return (
    <PartTable
      columns={[
        { label: label(columns, "level", locale), number: true, unit: (level) => planner("level", { level }) },
        { label: label(columns, "memo", locale) },
      ]}
      rows={mention.rows.map((row) => [
        ctx.number.format(figure(row, "level") ?? 0),
        text(row, "memo", locale),
      ])}
    />
  );
}

function BffGifts({ mention, ctx }: { mention: DataMention; ctx: DataPartContext }) {
  const columns = mention.section.columns.filter(
    (column) => column.type === "items" && column.key !== "neighbor",
  );
  const rows = mention.rows.flatMap((row) =>
    columns.flatMap((column) => {
      const list = items(row, column.key);
      return list.length === 0
        ? []
        : [[localize(column.label, ctx.locale), <Items key={column.key} list={list} ctx={ctx} />]];
    }),
  );
  return rows.length > 0 ? <PartTable columns={[{ label: "" }, { label: "" }]} rows={rows} /> : null;
}

function NeighborRequests({ mention, ctx }: { mention: DataMention; ctx: DataPartContext }) {
  const { locale } = ctx;
  const english = "eng" as Locale;
  const columns = mention.section.columns;
  const asked = grouped(
    mention.rows,
    (row) => `${text(row, "request", locale)}|${text(row, "details", locale)}`,
  ).map(([, rows]) => rows[0]);
  const table = (
    <PartTable
      columns={["request", "details", "category"].map((key) => ({
        label: label(columns, key, locale),
      }))}
      rows={asked.map((row) => {
        const request = text(row, "request", locale);
        const wanted = requestSubjects(text(row, "request", english), text(row, "details", english))
          .map((name) => ctx.named?.(name))
          .find(Boolean);
        const details = text(row, "details", locale);
        const href = ctx.request?.hrefOf(row);
        return [
          request,
          wanted ? (
            <Items list={[{ name: wanted.name, ref: wanted.id }]} ctx={ctx} />
          ) : href ? (
            <a href={href} className="link tap">
              {details}
            </a>
          ) : details === request ? null : (
            details
          ),
          text(row, "category", locale),
        ];
      })}
    />
  );
  return (
    <>
      {table}
      {ctx.request?.body}
    </>
  );
}

function SetPieces({ mention, ctx }: { mention: DataMention; ctx: DataPartContext }) {
  const { locale, entity } = ctx;
  return (
    <>
      {mention.rows.map((row, at) => {
        const pieces = items(row, "pieces");
        const others = pieces.filter((item) => item.ref !== entity.id);
        const worn = pieces.flatMap((item) => clothingNumber(item.ref) ?? []);
        const named = row.set;
        const page = setPage(
          ctx.sets ?? [],
          mention.key === "outfit-sets" ? "outfit-set" : "furniture-set",
          isLocalized(named) ? named.eng : undefined,
          mention.rows.length === 1,
        );
        return (
          <div key={at}>
            <Label>
              {page ? (
                <Link href={entityHref(page)} className="link tap">
                  {text(row, "set", locale)}
                </Link>
              ) : (
                text(row, "set", locale)
              )}
            </Label>
            <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
              {others.map((item, n) => (
                <li key={n}>
                  <Items list={[item]} ctx={ctx} />
                </li>
              ))}
            </ul>
            {mention.key === "outfit-sets" && worn.length > 0 && (
              <p className="mt-1.5 text-small">
                <Link href={studioHref(worn)} className="link tap">
                  {ctx.words.seeSet}
                </Link>
              </p>
            )}
          </div>
        );
      })}
    </>
  );
}

function RuledList({
  mention,
  ctx,
}: {
  mention: DataMention;
  ctx: DataPartContext;
}) {
  const rows = isRetiredTable(mention.key) ? mention.rows : mention.rows.slice(0, LIST_ROWS);
  const columns = filledColumns(mention, ctx, rows);
  const lead = columns.find((column) => column.type !== "number") ?? columns[0];
  if (!lead) return null;
  const ordered = [lead, ...columns.filter((column) => column !== lead)];
  return (
    <PartTable
      columns={ordered.map((column) => ({
        label: localize(column.label, ctx.locale),
        number: column.type === "number",
      }))}
      rows={rows.map((row) => ordered.map((column) => cellOf(row, column, ctx)))}
    />
  );
}

const GREENMARKET_BASE_STEP_DOWN = new Set(["Strange", "Plump"]);

function marketRange(row: Row, sell: number | null, bought: boolean): [number, number] | null {
  const low = figure(row, "market_low");
  const high = figure(row, "market_high");
  if (low !== null && high !== null) return [low, high];
  if (!bought || sell === null) return null;
  const base = sell % 2 === 1 && GREENMARKET_BASE_STEP_DOWN.has(text(row, "grade", "eng" as Locale)) ? sell - 1 : sell;
  return [Math.ceil(base / 2), base * 2];
}

function GradeTable({ mention, ctx }: { mention: DataMention; ctx: DataPartContext }) {
  const { locale } = ctx;
  const bought = mention.rows.some((row) => figure(row, "market_low") !== null);
  const colorOf = (row: Row) => {
    const name = items(row, "item")[0]?.name.eng;
    return name ? ctx.radiant?.find((found) => items(found, "variant")[0]?.name.eng === name) : undefined;
  };
  return (
    <ul className="overflow-hidden rounded-ctl border-2 border-line bg-paper">
      {mention.rows.map((row, at) => {
        const item = items(row, "item")[0];
        if (!item) return null;
        const entity = item.ref ? ctx.lookup(item.ref) : undefined;
        const sell = figure(row, "sell");
        const range = marketRange(row, sell, bought);
        const color = colorOf(row);
        const body = (
          <>
            <span className="flex size-14 flex-none items-center justify-center rounded-ctl bg-ground-deep">
              {entity?.icon && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={entity.icon} alt="" loading="lazy" decoding="async" className="size-12 object-contain" />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold leading-snug text-balance">{entity ? localize(entity.name, locale) : localize(item.name, locale)}</span>
              <span className="block text-fine text-muted">{text(row, "grade", locale)}</span>
              {color && text(color, "color", locale) && (
                <span className="mt-0.5 block text-fine text-muted">
                  {ctx.words.favoredBy(text(color, "color", locale))}
                </span>
              )}
            </span>
            <span className="flex-none text-right tabular-nums">
              {sell !== null && (
                <span className="inline-flex items-center gap-1 font-bold">
                  {ctx.number.format(sell)}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={DOUGH_ICON} alt="" loading="lazy" decoding="async" className="size-4 flex-none" />
                </span>
              )}
              {range && (
                <span className="mt-0.5 block text-fine text-muted">
                  <span className="block">{ctx.words.greenmarket}</span>
                  <span className="block">{ctx.words.range(ctx.number.format(range[0]), ctx.number.format(range[1]))}</span>
                </span>
              )}
            </span>
          </>
        );
        const rowClass = "flex min-h-16 items-center gap-3 px-3 py-2";
        return (
          <li key={at} className="border-t border-line first:border-t-0">
            {entity ? (
              <Link href={entityHref(entity)} className={`${rowClass} hover:bg-ground-deep`}>
                {body}
              </Link>
            ) : (
              <div className={rowClass}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function TrafficPrizes({ mention, ctx }: { mention: DataMention; ctx: DataPartContext }) {
  return (
    <>
      {mention.rows.map((row, at) => (
        <div key={at} className="mt-3 first:mt-0">
          <Label>{text(row, "result", ctx.locale)}</Label>
          <ul className="flex flex-col gap-1">
            {items(row, "prize").map((item, n) => (
              <li key={n}>
                <Items list={[item]} ctx={ctx} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}

const MEMO_ROWS_SHOWN = 30;

function Memos({ mention, ctx }: { mention: DataMention; ctx: DataPartContext }) {
  const { locale } = ctx;
  const columns = mention.section.columns;
  const required = mention.rows.some((row) => text(row, "unlock", locale));
  const planet = mention.section.id === "planet-memos";
  const heads = [
    { label: label(columns, "memo", locale) },
    ...(required ? [{ label: label(columns, "unlock", locale) }] : []),
  ];
  const cells = (rows: DataMention["rows"]) =>
    rows.map((row) => [text(row, "memo", locale), ...(required ? [text(row, "unlock", locale)] : [])]);
  const first = mention.rows.slice(0, MEMO_ROWS_SHOWN);
  const rest = mention.rows.slice(MEMO_ROWS_SHOWN);
  return (
    <>
      <p className="mb-2 text-small">
        <Link
          href={planet ? "/memos#planet-story" : `/memos#neighbor-${ctx.entity.slug}`}
          className="link tap font-bold"
        >
          {ctx.words.memosLink(planet)}
        </Link>
      </p>
      <PartTable columns={heads} rows={cells(first)} />
      {rest.length > 0 && (
        <MoreRows label={ctx.words.memoCount(mention.rows.length)}>
          <div className="mt-2">
            <PartTable columns={heads.map(() => ({ label: "" }))} rows={cells(rest)} />
          </div>
        </MoreRows>
      )}
    </>
  );
}

function TrafficQuestions({ mention, ctx }: { mention: DataMention; ctx: DataPartContext }) {
  const { locale } = ctx;
  return (
    <ol className="flex flex-col gap-3">
      {mention.rows.map((row, at) => (
        <li key={at} className="rounded-ctl border-2 border-line bg-paper px-3 py-2">
          <p className="font-bold">
            <span className="mr-1.5 text-muted tabular-nums">{figure(row, "no") ?? at + 1}.</span>
            {text(row, "question", locale)}
          </p>
          <ul className="mt-1 flex flex-col gap-0.5 text-small">
            {["a", "b", "c"].flatMap((key) =>
              text(row, key, locale) ? [<li key={key}>{text(row, key, locale)}</li>] : [],
            )}
          </ul>
          <Reveal collapsible summary={ctx.words.showAnswer}>
            <p className="font-bold">{text(row, "answer", locale)}</p>
          </Reveal>
        </li>
      ))}
    </ol>
  );
}

function Achievements({ mention, ctx }: { mention: DataMention; ctx: DataPartContext }) {
  const { columns } = mention.section;
  const labels = {
    name: label(columns, "name", ctx.locale),
    goal: label(columns, "goal", ctx.locale),
    count: label(columns, "count", ctx.locale),
    points: label(columns, "points", ctx.locale),
  };
  return (
    <AchievementList
      stacked
      labels={labels}
      achievements={groupAchievements(mention, ctx.locale).map((achievement) => ({
        ...achievement,
        nameHref: `/achievements#${achievementAnchor(achievement.english)}`,
      }))}
    />
  );
}

const LAYOUTS: Record<
  string,
  (props: { mention: DataMention; ctx: DataPartContext }) => ReactNode
> = {
  achievements: Achievements,
  "neighbor-routines": Routine,
  "crop-grades": GradeTable,
  "crop-grades/crops": OneRow,
  letters: Letters,
  "neighbor-stories/chapters": Stories,
  "friendship/co-build": CoBuild,
  "creature-sizes": SizeRange,
  "furniture-sets": SetPieces,
  "outfit-sets": SetPieces,
  "neighbor-homes/requests": DesignRequests,
  "neighbor-homes/furniture": RequestedFurniture,
  "bond-levels/bond-memos": BondMemos,
  "bond-levels/bff-gifts": BffGifts,
  "neighbor-requests": NeighborRequests,
  quests: Memos,
  "traffic-quiz/questions": TrafficQuestions,
  "traffic-quiz/prizes": TrafficPrizes,
};

const GROUP_TOTALS: Readonly<Record<string, string>> = { "catching/fish": "count" };

function filledColumns(mention: DataMention, ctx: DataPartContext, rows: Row[]): DataColumn[] {
  const { locale, entity } = ctx;
  const filled = (row: Row, column: DataColumn) =>
    column.type === "items"
      ? items(row, column.key).length > 0
      : column.type === "number"
        ? figure(row, column.key) !== null
        : text(row, column.key, locale) !== "";
  const english = "eng" as Locale;
  const ownName = (entity.name.eng ?? "").trim().toLowerCase();
  const onlyNamesItself = ([item, ...others]: DataItem[]) =>
    item !== undefined &&
    others.length === 0 &&
    !item.ref &&
    (item.qty ?? 1) === 1 &&
    ownName !== "" &&
    (item.name.eng ?? "").trim().toLowerCase() === ownName;
  const groupTotal = GROUP_TOTALS[`${mention.key}/${mention.section.id}`];
  return mention.section.columns.filter(
    (column) =>
      column.key !== groupTotal &&
      rows.some((row) => filled(row, column)) &&
      !mention.rows.every((row) =>
        items(row, column.key).some((item) => item.ref === entity.id),
      ) &&
      !mention.rows.every((row) => onlyNamesItself(items(row, column.key))) &&
      !(
        column.type === "text" &&
        ownName !== "" &&
        mention.rows.every((row) => text(row, column.key, english).trim().toLowerCase() === ownName)
      ),
  );
}

function cellOf(row: Row, column: DataColumn, ctx: DataPartContext): ReactNode {
  if (column.type === "items") return listed(items(row, column.key), ctx);
  if (column.type === "number") {
    const value = figure(row, column.key);
    return value === null ? null : ctx.number.format(value);
  }
  return text(row, column.key, ctx.locale) || null;
}

function OneRow({
  mention,
  ctx,
  omit,
}: {
  mention: DataMention;
  ctx: DataPartContext;
  omit?: ReadonlySet<string>;
}) {
  const row = mention.rows[0];
  const columns = filledColumns(mention, ctx, [row]).filter((column) => !omit?.has(column.key));
  return (
    <dl className="grid grid-cols-[minmax(6rem,38%)_minmax(0,1fr)] gap-x-3 text-small">
      {columns.map((column, at) => (
        <div key={column.key} className={`col-span-full grid grid-cols-subgrid ${at > 0 ? "border-t border-line" : ""}`}>
          <dt className="min-w-0 py-1.5 font-extrabold text-muted hyphens-auto [overflow-wrap:anywhere]">{localize(column.label, ctx.locale)}</dt>
          <dd className="min-w-0 py-1.5 text-pretty">{cellOf(row, column, ctx)}</dd>
        </div>
      ))}
    </dl>
  );
}

function specificLayout(mention: DataMention, entity: Entity) {
  if (mention.key === "islets" && entity.kind === "critter") return IsletNames;
  return LAYOUTS[`${mention.key}/${mention.section.id}`] ?? LAYOUTS[mention.key];
}

export function isOneRow(mention: DataMention, entity: Entity): boolean {
  return mention.key !== FLOWER_BREEDING_TABLE && mention.rows.length === 1 && !specificLayout(mention, entity);
}

function layoutFor(mention: DataMention, entity: Entity) {
  return specificLayout(mention, entity) ?? (isOneRow(mention, entity) ? OneRow : RuledList);
}

export function hasFacts(mention: DataMention, ctx: DataPartContext, omit?: ReadonlySet<string>): boolean {
  if (mention.key === FLOWER_BREEDING_TABLE) {
    return mention.rows.some((row) =>
      FLOWER_COLUMNS.some((key) => items(row, key).some((item) => item.ref === ctx.entity.id)),
    );
  }
  const rows = layoutFor(mention, ctx.entity) === OneRow ? mention.rows.slice(0, 1) : mention.rows;
  return filledColumns(mention, ctx, rows).some((column) => !omit?.has(column.key));
}

function truncated(mention: DataMention, entity: Entity): boolean {
  const layout = layoutFor(mention, entity);
  if (layout === RuledList) return !isRetiredTable(mention.key) && mention.rows.length > LIST_ROWS;
  if (layout === Routine) {
    const free = mention.rows.filter((row) => windowsOf(text(row, "hours", "eng" as Locale)).length === 0);
    return free.length > WORD_ROWS;
  }
  return false;
}

const ACCENT: Partial<Record<Entity["kind"], string>> = {
  neighbor: "neighbors",
  critter: "gallery",
};

function accentOf(entity: Entity): CSSProperties {
  const tone = ACCENT[entity.kind] ?? "starsea";
  return {
    "--accent": `var(--${tone}-deep)`,
    "--accent-text": `var(--${tone}-text)`,
  } as CSSProperties;
}

const LINKED_HEADINGS: ReadonlySet<string> = new Set(["starsea-call-pools"]);

export function DataParts({
  mentions,
  ctx,
  more,
  intro,
}: {
  mentions: DataMention[];
  ctx: DataPartContext;
  more: (mention: DataMention) => string;
  intro?: ReactNode;
}) {
  if (mentions.some((mention) => mention.key === FLOWER_BREEDING_TABLE)) {
    return <FlowerBreedingBlock entity={ctx.entity} locale={ctx.locale} />;
  }
  if (flowerDye(mentions, ctx.locale)) return <FlowerDyeBlock entity={ctx.entity} mentions={mentions} locale={ctx.locale} />;
  const tables = [...new Map(mentions.map((mention) => [mention.key, mention])).values()];
  const cut = tables.filter((table) =>
    mentions.some((mention) => mention.key === table.key && truncated(mention, ctx.entity)),
  );
  return (
    <div className="flex flex-col gap-1" style={accentOf(ctx.entity)}>
      {intro}
      {mentions.map((mention, at) => {
        const Layout = layoutFor(mention, ctx.entity);
        return (
          <div key={`${mention.key}-${mention.section.id}`} className={at > 0 ? "mt-4" : undefined}>
            {mentions.length > 1 && (
              <PartHeading>
                {LINKED_HEADINGS.has(mention.key) ? (
                  <Link href={tableSectionHref(mention.key, mention.section.id)} className="link tap text-ink!">
                    {localize(mention.section.title, ctx.locale)}
                  </Link>
                ) : (
                  localize(mention.section.title, ctx.locale)
                )}
              </PartHeading>
            )}
            {mention.intro && (
              <p lang={inEnglish(mention.intro, ctx.locale) ? "en" : undefined} className="mb-2 max-w-measure text-small text-muted">
                {localize(mention.intro, ctx.locale)}
              </p>
            )}
            <Layout mention={mention} ctx={ctx} />
          </div>
        );
      })}
      {cut.length > 0 && (
        <p className="mt-1 flex flex-wrap gap-x-4 text-fine">
          {cut.map((table) => (
            <Link key={table.key} href={tableHref(table.key)} className="link tap py-1">
              {tables.length > 1 ? localize(table.title, ctx.locale) : more(table)}
            </Link>
          ))}
        </p>
      )}
    </div>
  );
}

function groupHref(group: { key: string; mentions: DataMention[] }): string {
  return isRetiredTable(group.key) && group.mentions.length === 1
    ? tableSectionHref(group.key, group.mentions[0].section.id)
    : tableHref(group.key);
}

export function OneRowFacts({
  groups,
  ctx,
  omit = {},
}: {
  groups: { key: string; title: string; href?: string; mentions: DataMention[] }[];
  ctx: DataPartContext;
  omit?: Readonly<Record<string, ReadonlySet<string>>>;
}) {
  return (
    <ul
      className={`grid gap-3 ${groups.length > 1 ? "md:grid-cols-2" : "max-w-[35rem]"}`}
      style={accentOf(ctx.entity)}
    >
      {groups.map((group) => (
        <li key={group.key} className="panel min-w-0 px-4 py-3">
          <h3 className="mb-1 font-display text-lead font-extrabold">
            <Link href={group.href ?? groupHref(group)} className="link tap text-ink!">
              {group.title}
            </Link>
          </h3>
          {group.mentions.map((mention) => (
            <Fragment key={mention.section.id}>
              {group.mentions.length > 1 && <Label>{localize(mention.section.title, ctx.locale)}</Label>}
              <OneRow mention={mention} ctx={ctx} omit={omit[group.key]} />
            </Fragment>
          ))}
        </li>
      ))}
    </ul>
  );
}
