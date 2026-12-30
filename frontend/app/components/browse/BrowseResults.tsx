"use client";

import { Fragment, useMemo } from "react";
import { useTranslations } from "next-intl";
import { keepClosingQuote } from "@/lib/closing-quote";
import { FoundToggle, IsletChestToggles, RadiantToggle, SetComplete, StarsCycle, StarsRow } from "@/app/components/found";
import {
  IconTile,
  MarkGlyph,
  Rarity,
  Tag,
  type MarkGlyphName,
} from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { omnidexNumber } from "@/lib/omnidex-tabs";
import { applies, BrowseValueView } from "./BrowseValueView";
import { CookListButton } from "./CookListButton";
import type { PreviewHandlers } from "./HoverPreview";
import { SortArrow } from "./icons";
import { SceneGrid } from "./SceneGrid";
import type { BrowseConfig, BrowseCard, BrowseLink, BrowseSort, BrowseValue } from "./types";

interface ResultsProps {
  items: BrowseCard[];
  config: BrowseConfig;
  handlersFor: (item: BrowseCard) => PreviewHandlers;
  notes?: ReadonlyMap<string, readonly string[]>;
  phoneFrom?: number;
  listButton?: boolean;
}

function Notes({ notes, className }: { notes: readonly string[] | undefined; className?: string }) {
  if (!notes || notes.length === 0) return null;
  return (
    <span className={cn("flex flex-col items-start gap-1", className)}>
      {notes.map((note) => (
        <Tag key={note} wrap className="bg-tag-warning text-tag-warning-ink">
          {note}
        </Tag>
      ))}
    </span>
  );
}

function FieldLabel({ config, field }: { config: BrowseConfig; field: string }) {
  return (
    <span className={config.namedFields?.includes(field) ? "mr-1 flex-none" : "sr-only"}>{config.labels[field]}: </span>
  );
}

export function TileFacts({ item, config }: { item: BrowseCard; config: BrowseConfig }) {
  const lines = config.plate
    .map((line) => ({
      draw: line.draw,
      wrap: line.wrap,
      left: line.left.find((key) => applies(item.fields[key])),
      right: line.right && applies(item.fields[line.right]) ? line.right : undefined,
    }))
    .filter((line) => line.left || line.right);
  if (lines.length === 0) return null;
  return (
    <>
      {lines.map((line, index) => (
        <div key={index} className="flex min-h-5 items-center justify-between gap-1">
          {line.left && (
            <span className="flex min-w-0 flex-1 items-center">
              <FieldLabel config={config} field={line.left} />
              <TileValue value={item.fields[line.left]} draw={line.draw} wrap={line.wrap} />
            </span>
          )}
          {line.right && (
            <span
              title={config.labels[line.right]}
              className="ml-auto inline-flex shrink-0 items-center font-extrabold text-ink tabular-nums"
            >
              <FieldLabel config={config} field={line.right} />
              <BrowseValueView value={item.fields[line.right]} variant="plate" />
            </span>
          )}
        </div>
      ))}
    </>
  );
}

function NamedLinks({ glyph, links }: { glyph: MarkGlyphName; links: BrowseLink[] }) {
  const bs = useTranslations("browse");
  const names = links.map((link) => link.label).join(", ");
  return (
    <span title={names} className="relative grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-1 leading-tight">
      <MarkGlyph name={glyph} className="size-[13px]! self-center" />
      <span aria-hidden className="min-w-0 break-words">
        <span className="text-ink">{links[0]?.label}</span>
        {links.length > 1 && (
          <span className="whitespace-nowrap tabular-nums"> {bs("andMore", { count: links.length - 1 })}</span>
        )}
      </span>
      <span className="sr-only">{names}</span>
    </span>
  );
}

function TileValue({ value, draw, wrap = false }: { value: BrowseValue; draw?: MarkGlyphName; wrap?: boolean }) {
  if (draw && value.type === "links") return <NamedLinks glyph={draw} links={value.links} />;
  return (
    <BrowseValueView
      value={value}
      variant="plate"
      className={
        value.type === "links" && value.links.length > 1 ? "min-w-0" : wrap ? "min-w-0 hyphens-auto [overflow-wrap:anywhere]" : "min-w-0 truncate"
      }
    />
  );
}

export function mainLinkProps(handlers: PreviewHandlers) {
  return { ...handlers, "data-browse-main": "" };
}

const LABELED = /^(.{1,30}?)\s*[:：]\s*(\S.*)$/u;
const COMMON_LABEL = 3;

function commonLabels(items: readonly BrowseCard[]): ReadonlySet<string> {
  const counts = new Map<string, number>();
  for (const item of items) {
    const label = LABELED.exec(item.name)?.[1];
    if (label) counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return new Set([...counts].filter(([, count]) => count >= COMMON_LABEL).map(([label]) => label));
}

function splitName(name: string, labels: ReadonlySet<string>): { label?: string; rest: string } {
  const parts = LABELED.exec(name);
  return parts && labels.has(parts[1]) ? { label: parts[1], rest: parts[2] } : { rest: name };
}

export function EntityTile({
  item,
  config,
  handlers,
  labels = new Set(),
  eager = false,
  notes,
  listButton = false,
}: {
  item: BrowseCard;
  config: BrowseConfig;
  handlers: PreviewHandlers;
  labels?: ReadonlySet<string>;
  eager?: boolean;
  notes?: readonly string[];
  listButton?: boolean;
}) {
  const bs = useTranslations("browse");
  const { label, rest } = splitName(item.name, labels);
  const entryNumber = config.numbered ? omnidexNumber(item.catalogNo) : null;
  const icon = (
    <IconTile
      entity={item.art}
      label={item.name}
      eager={eager}
      size="fill"
      round={false}
      className="aspect-[16/11]! border-transparent! bg-transparent! [&>svg]:size-auto! [&>svg]:h-[82%]!"
    />
  );
  return (
    <div className="relative flex h-full min-w-0 flex-col">
      <div className="border-b-[7px] border-peach-deep pb-1">{icon}</div>
      <div className="flex flex-1 flex-col gap-0.5 px-1 pt-3 pb-0.5">
        {entryNumber !== null && (
          <span className="text-micro font-bold text-muted tabular-nums">
            {bs("entryNumber", { number: entryNumber })}
          </span>
        )}
        {label && (
          <span aria-hidden className="text-micro font-extrabold text-section-text">
            {label}
          </span>
        )}
        <Link
          href={item.href}
          {...mainLinkProps(handlers)}
          aria-label={label ? item.name : undefined}
          title={label ? item.name : undefined}
          className="tile-name min-h-[2lh] rounded-[4px] font-display text-lead leading-[1.15] font-semibold text-ink no-underline outline-offset-4 after:absolute after:inset-0 after:rounded-panel hover:underline"
        >
          {keepClosingQuote(rest)}
        </Link>
        {item.rarity !== undefined && <Rarity rarity={item.rarity} className="my-0.5 self-start" />}
        <div className="text-fine text-muted">
          <TileFacts item={item} config={config} />
        </div>
        <Notes notes={notes} className="mt-1" />
      </div>
      {item.chests && <IsletChestToggles isletId={item.id} name={item.name} variant="card" className="mt-1" />}
      <FoundToggle
        id={item.id}
        kind={item.kind}
        name={item.name}
        className="absolute top-1.5 right-1.5 z-lift"
      />
      {item.kind === "critter" && (
        <div className="absolute top-1.5 left-1.5 z-lift flex items-center">
          <StarsCycle id={item.id} name={item.name} />
          <RadiantToggle id={item.id} kind={item.kind} name={item.name} />
        </div>
      )}
      {listButton && (
        <div className="px-1 pt-1 pb-1">
          <CookListButton id={item.id} name={item.name} />
        </div>
      )}
    </div>
  );
}

const FIRST_ROW = 6;

function phoneMark(index: number, phoneFrom: number | undefined) {
  return phoneFrom !== undefined && index >= phoneFrom ? { "data-phone-hidden": "" } : {};
}

export function BrowseGrid({ items, config, handlersFor, notes, phoneFrom, listButton }: ResultsProps) {
  const labels = useMemo(() => commonLabels(items), [items]);
  if (config.layout === "scenes") return <SceneGrid items={items} handlersFor={handlersFor} phoneFrom={phoneFrom} />;
  return (
    <ul className="tile-grid">
      {items.map((item, index) => (
        <li key={item.id} data-preview-anchor {...phoneMark(index, phoneFrom)} className="min-w-0">
          <EntityTile
            item={item}
            config={config}
            handlers={handlersFor(item)}
            labels={labels}
            eager={index < FIRST_ROW}
            notes={notes?.get(item.id)}
            listButton={listButton}
          />
        </li>
      ))}
    </ul>
  );
}

function ownLine(value: BrowseValue): boolean {
  return value.type === "text" && value.text.length > 24;
}

function SortHeader({
  label,
  field,
  sort,
  align,
  onSort,
}: {
  label: string;
  field: string;
  sort: BrowseSort | undefined;
  align?: "left" | "right";
  onSort: (field: string) => void;
}) {
  const bs = useTranslations("browse");
  const active = sort?.field === field ? sort.dir : null;
  return (
    <button
      type="button"
      onClick={() => onSort(field)}
      className={cn(
        "group/sort inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-[4px] font-extrabold hover:underline",
        align === "right" && "flex-row-reverse",
      )}
    >
      {label}
      {active ? (
        <SortArrow dir={active} />
      ) : (
        <SortArrow dir="asc" className="opacity-0 group-hover/sort:opacity-60 group-focus-visible/sort:opacity-60" />
      )}
      {active && (
        <span className="sr-only">
          {active === "asc" ? bs("sortedAscending") : bs("sortedDescending")}
        </span>
      )}
    </button>
  );
}

function ListColumnTitle() {
  const cl = useTranslations("cookList");
  return <>{cl("columnList")}</>;
}

export function BrowseTable({
  items,
  config,
  handlersFor,
  sort,
  onSort,
  notes,
  phoneFrom,
  listButton,
}: ResultsProps & { sort: BrowseSort | undefined; onSort: (field: string) => void }) {
  const bs = useTranslations("browse");
  const ariaSort = (field: string | undefined) =>
    field && sort?.field === field
      ? sort.dir === "asc"
        ? ("ascending" as const)
        : ("descending" as const)
      : undefined;
  const columns = config.columns.filter((column) => items.some((item) => applies(item.fields[column.field])));
  const stacked = columns.filter((column) => column.stack && !column.wideOnly);
  return (
    <div className="overflow-x-auto rounded-ctl">
      <table className="wiki-table">
        <thead>
          <tr>
            <th scope="col" className="w-10 p-0!">
              <span className="sr-only">{bs("markColumn")}</span>
            </th>
            {config.numbered && (
              <th scope="col" className="w-12 py-0.5! whitespace-nowrap">
                {bs("numberColumn")}
              </th>
            )}
            <th scope="col" aria-sort={ariaSort("name")} className="py-0.5! pl-1!">
              <SortHeader label={bs("nameColumn")} field="name" sort={sort} onSort={onSort} />
            </th>
            {listButton && (
              <th scope="col" className="hidden py-0.5! whitespace-nowrap md:table-cell">
                <ListColumnTitle />
              </th>
            )}
            {columns.map((column) => (
              <th
                key={column.field}
                scope="col"
                aria-sort={ariaSort(column.sortField)}
                className={cn(
                  "py-0.5! whitespace-nowrap",
                  column.align === "right" && "text-right!",
                  column.stack && "hidden md:table-cell",
                )}
              >
                {column.sortField ? (
                  <SortHeader
                    label={config.labels[column.field]}
                    field={column.sortField}
                    sort={sort}
                    align={column.align}
                    onSort={onSort}
                  />
                ) : (
                  config.labels[column.field]
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((item, index) => {
            const second = stacked.filter((column) => applies(item.fields[column.field]));
            const inline = second.filter((column) => !ownLine(item.fields[column.field]));
            const long = second.filter((column) => ownLine(item.fields[column.field]));
            return (
              <tr key={item.id} {...handlersFor(item)} {...phoneMark(index, phoneFrom)}>
                <td className="p-0! align-top md:align-middle">
                  <FoundToggle id={item.id} kind={item.kind} name={item.name} />
                  {item.chests && <IsletChestToggles isletId={item.id} name={item.name} variant="icon" />}
                  {item.pieceIds && (
                    <span className="flex h-11 w-10 items-center justify-center">
                      <SetComplete ids={item.pieceIds} />
                    </span>
                  )}
                </td>
                {config.numbered && (
                  <td className="text-fine text-muted tabular-nums">{omnidexNumber(item.catalogNo)}</td>
                )}
                <th scope="row" className="relative w-full max-w-0 py-1! pl-1! text-left font-semibold md:w-auto md:max-w-none">
                  <Link
                    href={item.href}
                    data-browse-main
                    className="group/row flex min-h-9 items-center gap-2.5 rounded-[4px]"
                  >
                    <IconTile entity={item.art} size="sm" />
                    <span
                      title={item.name}
                      className={cn(
                        "link min-w-0 truncate group-hover/row:underline md:whitespace-nowrap",
                        listButton && "md:max-w-[15rem]",
                      )}
                    >
                      {item.name}
                    </span>
                  </Link>
                  <StarsRow id={item.id} kind={item.kind} name={item.name} className="pl-[2.875rem]" />
                  {inline.length > 0 && (
                    <div className="relative -mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 pb-1.5 pl-[2.875rem] text-fine text-muted md:hidden">
                      {inline.map((column, index) => (
                        <Fragment key={column.field}>
                          {index > 0 && <span aria-hidden>·</span>}
                          <span className="relative inline-flex max-w-full min-w-0 items-center truncate whitespace-nowrap">
                            <FieldLabel config={config} field={column.field} />
                            {column.glyph && (
                              <MarkGlyph name={column.glyph} className="mr-1 size-[13px]!" />
                            )}
                            <BrowseValueView value={item.fields[column.field]} variant="stack" />
                          </span>
                        </Fragment>
                      ))}
                    </div>
                  )}
                  <Notes notes={notes?.get(item.id)} className="relative pb-1.5 pl-[2.875rem]" />
                  {long.map((column) => (
                    <div
                      key={column.field}
                      className="relative -mt-1 truncate pb-1.5 pl-[2.875rem] text-fine text-muted md:hidden"
                    >
                      <FieldLabel config={config} field={column.field} />
                      <BrowseValueView value={item.fields[column.field]} variant="stack" />
                    </div>
                  ))}
                  {listButton && (
                    <div className="relative pb-1.5 pl-[2.875rem] md:hidden">
                      <CookListButton id={item.id} name={item.name} />
                    </div>
                  )}
                </th>
                {listButton && (
                  <td className="hidden px-2! py-1! align-middle whitespace-nowrap md:table-cell">
                    <CookListButton id={item.id} name={item.name} compact />
                  </td>
                )}
                {columns.map((column) => (
                  <td
                    key={column.field}
                    className={cn(
                      column.align === "right" && "text-right font-bold whitespace-nowrap",
                      column.nowrap && "whitespace-nowrap",
                      column.stack ? "hidden md:table-cell" : "pt-3! align-top md:pt-2! md:align-middle",
                    )}
                  >
                    <BrowseValueView value={item.fields[column.field] ?? { type: "none" }} />
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
