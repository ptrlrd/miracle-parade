import type { CSSProperties, ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/locales";
import type {
  DataCell,
  DataColumn,
  DataItem,
  DataMention,
} from "@/lib/data-tables";
import { clothingNumber, studioHref } from "@/lib/character";
import { entityHref } from "@/lib/entity-links";
import { isletPage, rowIsletName } from "@/lib/islets";
import { requestSubjects } from "@/lib/item-finder";
import { localize } from "@/lib/localize";
import { setPage } from "@/lib/sets";
import type { Entity, Localized } from "@/types/game-data";

type Row = Record<string, DataCell>;

export interface DataPartContext {
  entity: Entity;
  locale: Locale;
  lookup: (id: string) => Entity | undefined;
  named?: (englishName: string) => Entity | undefined;
  sets?: readonly Entity[];
  islets?: readonly Entity[];
  number: Intl.NumberFormat;
  words: { anyTime: string; chapter: (n: number) => string; seeSet: string };
}

const LIST_ROWS = 8;
const WORD_ROWS = 12;

function isLocalized(cell: DataCell): cell is Localized {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell);
}

function text(row: Row, key: string, locale: Locale): string {
  const cell = row[key];
  if (typeof cell === "string") return cell;
  if (typeof cell === "number") return String(cell);
  return isLocalized(cell) ? localize(cell, locale) : "";
}

function figure(row: Row, key: string): number | null {
  const cell = row[key];
  return typeof cell === "number" ? cell : null;
}

function items(row: Row, key: string): DataItem[] {
  const cell = row[key];
  return Array.isArray(cell) ? cell : [];
}

function label(columns: DataColumn[], key: string, locale: Locale): string {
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

function Items({
  list,
  ctx,
  everyQty = false,
}: {
  list: DataItem[];
  ctx: DataPartContext;
  everyQty?: boolean;
}) {
  return (
    <>
      {list.map((item, at) => {
        const entity = item.ref ? ctx.lookup(item.ref) : undefined;
        const name = entity
          ? localize(entity.name, ctx.locale)
          : localize(item.name, ctx.locale);
        return (
          <span
            key={at}
            className="mr-2 inline-flex items-center gap-1 align-middle last:mr-0"
          >
            {entity?.icon && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={entity.icon}
                alt=""
                loading="lazy"
                decoding="async"
                className="size-5 flex-none object-contain"
              />
            )}
            {entity ? (
              <Link href={entityHref(entity)} className="link">
                {name}
              </Link>
            ) : (
              name
            )}
            {item.qty !== undefined && (everyQty || item.qty !== 1) && (
              <span className="text-muted tabular-nums">
                ×{ctx.number.format(item.qty)}
              </span>
            )}
            {at < list.length - 1 && (
              <span className="-ml-1 text-muted">,</span>
            )}
          </span>
        );
      })}
    </>
  );
}

function PartHeading({ children }: { children: ReactNode }) {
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

function Words({ children }: { children: ReactNode }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 font-bold">{children}</ul>
  );
}

function Timeline({
  entries,
}: {
  entries: { when: string; what: ReactNode }[];
}) {
  return (
    <ol className="ml-1.5 border-l-[3px] border-line pl-4">
      {entries.map((entry, at) => (
        <li key={at} className="relative pb-3 last:pb-0">
          <span
            aria-hidden
            className="absolute top-1.5 -left-[1.5rem] size-3 rounded-full border-[3px] border-(--accent) bg-paper"
          />
          <p className="text-fine font-extrabold text-(--accent-text)">
            {entry.when}
          </p>
          <div>{entry.what}</div>
        </li>
      ))}
    </ol>
  );
}

function windowsOf(hours: string): [number, number][] {
  return [
    ...hours.matchAll(/(\d{1,2}):(\d{2})\s*[–-]\s*(\d{1,2}):(\d{2})/g),
  ].map((match) => [
    Number(match[1]) + Number(match[2]) / 60,
    Number(match[3]) + Number(match[4]) / 60,
  ]);
}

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
                <span className="relative block h-2 rounded-full bg-panel">
                  <span className="sr-only">{text(row, "hours", locale)}</span>
                  {windows.map(([from, to], n) => (
                    <span
                      key={n}
                      aria-hidden
                      className="absolute top-0 h-2 rounded-full bg-(--accent)"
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
  const entries = grouped(mention.rows, (row) => text(row, "when", locale)).map(
    ([when, rows]) => ({
      when,
      what: (
        <ul>
          {rows.map((row, at) => (
            <li key={at}>
              {text(row, "subject", locale)}
              {items(row, "gift").length > 0 && (
                <span className="text-muted">
                  {" · "}
                  <Items list={items(row, "gift")} ctx={ctx} />
                </span>
              )}
            </li>
          ))}
        </ul>
      ),
    }),
  );
  return <Timeline entries={entries} />;
}

function Stories({
  mention,
  ctx,
}: {
  mention: DataMention;
  ctx: DataPartContext;
}) {
  const { locale } = ctx;
  return (
    <Timeline
      entries={mention.rows.map((row) => ({
        when: text(row, "unlock", locale),
        what: (
          <>
            <span className="text-muted">
              {ctx.words.chapter(figure(row, "chapter") ?? 0)}
            </span>{" "}
            <span className="font-bold">{text(row, "title", locale)}</span>
            {items(row, "reward").length > 0 && (
              <span className="text-muted">
                {" · "}
                <Items list={items(row, "reward")} ctx={ctx} />
              </span>
            )}
          </>
        ),
      }))}
    />
  );
}

function Steps({ children }: { children: ReactNode[] }) {
  return (
    <ol className="flex flex-col gap-1.5">
      {children.map((child, at) => (
        <li
          key={at}
          className="grid grid-cols-[1.6rem_minmax(0,1fr)] items-start gap-2"
        >
          <span className="grid size-[1.6rem] place-items-center rounded-full bg-ink font-display text-fine font-extrabold text-paper">
            {at + 1}
          </span>
          <span className="pt-0.5">{child}</span>
        </li>
      ))}
    </ol>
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
  const builds = grouped(mention.rows, (row) =>
    String(figure(row, "house") ?? ""),
  );
  return (
    <>
      {builds.map(([house, rows]) => (
        <div key={house}>
          <Label>
            {label(mention.section.columns, "house", locale)} {house}
          </Label>
          <Steps>
            {rows.map((row, at) => (
              <span key={at}>
                <span className="font-bold">{text(row, "action", locale)}</span>
                <span className="text-muted">{" · "}</span>
                <Items list={items(row, "cost")} ctx={ctx} />
              </span>
            ))}
          </Steps>
        </div>
      ))}
    </>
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
  const counts = grouped(mention.rows, (row) => text(row, "unlock", locale));
  const usual = counts.sort((a, b) => b[1].length - a[1].length)[0]?.[0];
  return (
    <Words>
      {mention.rows.map((row, at) => {
        const unlock = text(row, "unlock", locale);
        const page = isletPage(ctx.islets ?? [], rowIsletName(row));
        return (
          <li key={at}>
            {page ? (
              <Link href={entityHref(page)} className="link">
                {text(row, "islet", locale)}
              </Link>
            ) : (
              text(row, "islet", locale)
            )}
            {unlock && unlock !== usual && (
              <span className="ml-1.5 font-normal text-muted">{unlock}</span>
            )}
          </li>
        );
      })}
    </Words>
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
  return (
    <>
      {mention.rows.map((row, at) => (
        <div key={at} className="mt-3 first:mt-0">
          <Label>{text(row, "request", locale)}</Label>
          <p className="text-muted">{text(row, "opens", locale)}</p>
          <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
            {[1, 2, 3, 4, 5].map((stars) => {
              const need = figure(row, `s${stars}`);
              return need === null ? null : (
                <li key={stars}>
                  <span
                    className="font-extrabold text-(--accent-text)"
                    aria-hidden
                  >
                    {stars}★
                  </span>
                  <span className="sr-only">
                    {label(mention.section.columns, `s${stars}`, locale)}
                  </span>{" "}
                  <span className="font-bold">{ctx.number.format(need)}</span>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </>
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
  const lists = grouped(
    mention.rows,
    (row) => `${text(row, "request", locale)} · ${text(row, "group", locale)}`,
  );
  return (
    <>
      {lists.map(([title, rows]) => (
        <div key={title}>
          <Label>{title}</Label>
          <ul className="flex flex-col gap-1">
            {rows.map((row, at) => (
              <li key={at}>
                <Items list={items(row, "furniture")} ctx={ctx} everyQty />
                {figure(row, "bonus") !== null && (
                  <span className="ml-2 text-muted tabular-nums">
                    +{ctx.number.format(figure(row, "bonus") ?? 0)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}

function BondMemos({ mention, ctx }: { mention: DataMention; ctx: DataPartContext }) {
  const { locale } = ctx;
  const level = label(mention.section.columns, "level", locale);
  return (
    <Timeline
      entries={mention.rows.map((row) => ({
        when: `${level} ${ctx.number.format(figure(row, "level") ?? 0)}`,
        what: <span className="font-bold">{text(row, "memo", locale)}</span>,
      }))}
    />
  );
}

function BffGifts({ mention, ctx }: { mention: DataMention; ctx: DataPartContext }) {
  const columns = mention.section.columns.filter(
    (column) => column.type === "items" && column.key !== "neighbor",
  );
  return (
    <>
      {mention.rows.map((row, at) => (
        <dl key={at} className="flex flex-col gap-1.5">
          {columns.map((column) => {
            const list = items(row, column.key);
            return list.length === 0 ? null : (
              <div key={column.key} className="flex flex-wrap items-baseline gap-x-2.5">
                <dt className="text-fine font-extrabold text-(--accent-text)">
                  {localize(column.label, ctx.locale)}
                </dt>
                <dd className="min-w-0 font-bold">
                  <Items list={list} ctx={ctx} />
                </dd>
              </div>
            );
          })}
        </dl>
      ))}
    </>
  );
}

function NeighborRequests({ mention, ctx }: { mention: DataMention; ctx: DataPartContext }) {
  const { locale } = ctx;
  const english = "eng" as Locale;
  const asked = grouped(
    mention.rows,
    (row) => `${text(row, "request", locale)}|${text(row, "details", locale)}`,
  ).map(([, rows]) => rows[0]);
  return (
    <ul>
      {asked.map((row, at) => {
        const request = text(row, "request", locale);
        const wanted = requestSubjects(text(row, "request", english), text(row, "details", english))
          .map((name) => ctx.named?.(name))
          .find(Boolean);
        const linked = wanted ? localize(wanted.name, locale) : "";
        const facts = [text(row, "details", locale), text(row, "category", locale)].filter(
          (fact, n, all) => fact && fact !== request && fact !== linked && all.indexOf(fact) === n,
        );
        return (
          <li
            key={at}
            className="border-b-2 border-dashed border-line py-2 first:pt-0 last:border-b-0"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-display font-extrabold">{request}</span>
              {wanted && <Items list={[{ name: wanted.name, ref: wanted.id }]} ctx={ctx} />}
            </div>
            {facts.length > 0 && <div className="text-small text-muted">{facts.join(" · ")}</div>}
          </li>
        );
      })}
    </ul>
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
                <Link href={entityHref(page)} className="link">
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
                <Link href={studioHref(worn)} className="link">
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
  const { locale, entity } = ctx;
  const columns = mention.section.columns.filter(
    (column) =>
      !mention.rows.every((row) =>
        items(row, column.key).some((item) => item.ref === entity.id),
      ),
  );
  const lead = columns.find((column) => column.type !== "number") ?? columns[0];
  if (!lead) return null;
  const rest = columns.filter((column) => column !== lead);
  const cell = (row: Row, column: DataColumn): ReactNode => {
    if (column.type === "items") {
      const list = items(row, column.key);
      return list.length > 0 ? <Items list={list} ctx={ctx} /> : null;
    }
    if (column.type === "number") {
      const value = figure(row, column.key);
      return value === null
        ? null
        : `${localize(column.label, locale)} ${ctx.number.format(value)}`;
    }
    return text(row, column.key, locale) || null;
  };
  return (
    <ul>
      {mention.rows.slice(0, LIST_ROWS).map((row, at) => {
        const facts = rest
          .map((column) => ({ key: column.key, value: cell(row, column) }))
          .filter(
            (fact) =>
              fact.value !== null && fact.value !== text(row, lead.key, locale),
          );
        return (
          <li
            key={at}
            className="border-b-2 border-dashed border-line py-2 first:pt-0 last:border-b-0"
          >
            <div className="font-display font-extrabold">{cell(row, lead)}</div>
            {facts.length > 0 && (
              <div className="text-small text-muted">
                {facts.map((fact, n) => (
                  <span key={fact.key}>
                    {n > 0 && " · "}
                    {fact.value}
                  </span>
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const LAYOUTS: Record<
  string,
  (props: { mention: DataMention; ctx: DataPartContext }) => ReactNode
> = {
  "neighbor-routines": Routine,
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
};

function layoutFor(mention: DataMention, entity: Entity) {
  if (mention.key === "islets" && entity.kind === "critter") return IsletNames;
  return (
    LAYOUTS[`${mention.key}/${mention.section.id}`] ??
    LAYOUTS[mention.key] ??
    RuledList
  );
}

const ACCENT: Partial<Record<Entity["kind"], string>> = {
  neighbor: "neighbors",
  critter: "gallery",
};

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
  const tables = [...new Map(mentions.map((mention) => [mention.key, mention])).values()];
  const tone = ACCENT[ctx.entity.kind] ?? "starsea";
  const accent = {
    "--accent": `var(--${tone}-deep)`,
    "--accent-text": `var(--${tone}-text)`,
  } as CSSProperties;
  return (
    <div className="flex flex-col gap-1" style={accent}>
      {intro}
      {mentions.map((mention) => {
        const Layout = layoutFor(mention, ctx.entity);
        return (
          <div key={`${mention.key}-${mention.section.id}`}>
            {mentions.length > 1 && (
              <PartHeading>
                {localize(mention.section.title, ctx.locale)}
              </PartHeading>
            )}
            <Layout mention={mention} ctx={ctx} />
          </div>
        );
      })}
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-fine">
        {tables.map((table) => (
          <Link key={table.key} href={`/data/${table.key}`} className="link">
            {tables.length > 1 ? localize(table.title, ctx.locale) : more(table)}
          </Link>
        ))}
      </p>
    </div>
  );
}
