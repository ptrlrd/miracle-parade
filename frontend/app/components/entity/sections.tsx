import { InfoModel } from "./InfoModel";
import { ModelView } from "./ModelView";
import { Hyphenated } from "@/app/components/ui/Hyphenated";
import { JumpRow } from "@/app/components/ui/JumpRow";
import { EditTab, HistoryTab } from "@/app/components/contribute/ArticleTabLinks";
import { keepClosingQuote } from "@/lib/closing-quote";
import { backendUrl } from "@/lib/backend";
import { Fragment, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { SpecimenArt } from "@/app/components/art/SpecimenArt";
import { WhenSignedIn } from "@/app/components/account/WhenSignedIn";
import { FoundTag, StarsLine } from "@/app/components/found";
import { Icon } from "@/app/components/shell/icons";
import {
  EnglishNote,
  FieldValue,
  IconTile,
  Rarity,
  RuledList,
  RuledRow,
  SECTION_CLASS,
  Tag,
} from "@/app/components/ui";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { isCut } from "@/lib/cutoff";
import { typeWithClass } from "@/lib/creature-class";
import { isCrop } from "@/lib/crops";
import { omnidexTab } from "@/lib/omnidex-tabs";
import { entityHref, KIND_SEGMENT, sectionTitleKey, entitySegment } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { sharedPrefix } from "@/lib/name-prefix";
import { artSource } from "@/lib/placeholder-art";
import {
  SEASONS,
  WEATHERS,
  type Birthday,
  type Entity,
  type Field,
  type HourRange,
  type Localized,
  type Season,
  type Weather,
} from "@/types/game-data";
import { CutoffList } from "./CutoffList";
import { HoverCard } from "./HoverCard";
import { useDetailStrings } from "./strings";

export function useTypeLabel(entity: Entity): string {
  const t = useTranslations();
  if (entity.kind === "critter") return t(`critterCategory.${entity.category}`);
  if (entity.kind === "neighbor" && entity.role === "npc") return t("detail.npc");
  if (isCrop(entity)) return t("kinds.crop");
  return t(`kinds.${entity.kind}`);
}

export function useClassedTypeLabel(entity: Entity): string {
  const locale = useLocale() as Locale;
  return typeWithClass(entity, useTypeLabel(entity), locale);
}

export function useBirthdayFormat(): (birthday: Birthday) => string {
  const locale = useLocale() as Locale;
  const format = new Intl.DateTimeFormat(HTML_LANG[locale], {
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
  return ({ month, day }) => format.format(new Date(Date.UTC(2024, month - 1, day)));
}

export function joinList(locale: Locale, nodes: ReactNode[]): ReactNode {
  const parts = new Intl.ListFormat(HTML_LANG[locale], {
    style: "long",
    type: "conjunction",
  }).formatToParts(nodes.map((_, index) => String(index)));
  return parts.map((part, index) => (
    <Fragment key={index}>{part.type === "element" ? nodes[Number(part.value)] : part.value}</Fragment>
  ));
}

export const hh = (hour: number) => `${String(hour).padStart(2, "0")}:00`;
export const hourRange = ([start, end]: HourRange) => `${hh(start)}–${hh(end)}`;

export function Crumbs({ entity }: { entity: Entity }) {
  const locale = useLocale() as Locale;
  const t = useTranslations();
  const s = useDetailStrings();
  const segment = entitySegment(entity);
  const galleryTab =
    entity.kind === "critter" || entity.kind === "crop" || entity.kind === "forage" ? omnidexTab(entity) : null;
  const crumb = "inline-flex min-h-11 items-center font-semibold no-underline hover:underline hover:bg-transparent!";
  const back = "max-sm:before:mr-2 max-sm:before:text-[1.5rem] max-sm:before:leading-none max-sm:before:content-['‹']";
  const hide = "max-sm:hidden";
  const sep = (
    <li aria-hidden className={cn("shrink-0 text-muted", hide)}>
      /
    </li>
  );
  return (
    <nav aria-label={s.breadcrumb} className="min-w-0 text-small text-muted">
      <ol className="flex flex-wrap items-center gap-x-2">
        <li className={cn("shrink-0", hide)}>
          <Link href="/" className={crumb}>
            {t("nav.home")}
          </Link>
        </li>
        {sep}
        <li className={cn("shrink-0", galleryTab ? hide : "")}>
          <Link href={`/${segment}`} className={cn(crumb, !galleryTab && back)}>
            {t(sectionTitleKey(segment))}
          </Link>
        </li>
        {galleryTab && (
          <>
            {sep}
            <li className="shrink-0">
              <Link href={`/gallery?type=${galleryTab}`} className={cn(crumb, back)}>
                {t(`omnidex.tabs.${galleryTab}`)}
              </Link>
            </li>
            {sep}
          </>
        )}
        {segment !== "gallery" && sep}
        <li aria-current="page" className={cn("min-w-0 truncate font-bold text-ink", hide)}>
          {localize(entity.name, locale)}
        </li>
      </ol>
    </nav>
  );
}

const TAB = "inline-flex min-h-11 items-center px-3 text-small font-bold";

function PlannedTab({ label, hint, slip }: { label: string; hint: string; slip: string }) {
  return (
    <span aria-disabled="true" title={hint} className={cn(TAB, "cursor-not-allowed text-muted opacity-70")}>
      {label}
      <span aria-hidden className="ml-1.5 rounded-tag border border-dashed border-rule-strong px-1 text-micro leading-4 max-md:hidden">
        {slip}
      </span>
      <span className="sr-only"> ({hint})</span>
    </span>
  );
}

export function ArticleTabs({ entity }: { entity: Entity }) {
  const s = useDetailStrings();
  const slip = useTranslations("plate")("planned");
  const live = Boolean(backendUrl());
  const link = cn(TAB, "text-muted no-underline hover:bg-raise hover:text-ink");
  return (
    <div className="flex shrink-0 items-center">
      <span aria-current="page" className={cn(TAB, "text-ink shadow-[inset_0_-3px_0_var(--lantern)] max-sm:hidden")}>
        {s.tabArticle}
      </span>
      {live ? (
        <HistoryTab entryId={entity.id} label={s.tabHistory} className={link} />
      ) : (
        <PlannedTab label={s.tabHistory} hint={s.tabPlanned} slip={slip} />
      )}
      {live ? (
        <EditTab entryId={entity.id} label={s.tabEdit} className={link} />
      ) : (
        <PlannedTab label={s.tabEdit} hint={s.tabPlanned} slip={slip} />
      )}
    </div>
  );
}

export interface InfoRow {
  label: string;
  value: ReactNode;
  eng?: string;
  translated?: boolean;
  signedIn?: boolean;
}
export interface InfoGroup {
  title: string;
  rows: InfoRow[];
}

export function Infobox({
  entity,
  groups,
  hasModel = false,
  lead,
  englishNote,
  className,
}: {
  entity: Entity;
  groups: InfoGroup[];
  hasModel?: boolean;
  lead?: ReactNode;
  englishNote?: string;
  className?: string;
}) {
  const locale = useLocale() as Locale;
  const s = useDetailStrings();
  const name = localize(entity.name, locale);
  return (
    <aside
      id="details"
      aria-labelledby="details-title"
      className={cn(
        "infobox on-sheet scroll-mt-[calc(var(--jump-height,3rem)+1rem)] self-start rounded-callout bg-ground-deep p-5 sm:p-6",
        SECTION_CLASS[KIND_SEGMENT[entity.kind]],
        className,
      )}
    >
      <h2 id="details-title" className="mb-3 text-headline font-semibold">
        {s.details}
      </h2>
      {entity.kind === "neighbor" ? (
        <InfoModel
          id={entity.id}
          label={name}
          hasModel={hasModel}
          poster={<SpecimenArt source={artSource(entity)} label={name} eager className="size-28" />}
        />
      ) : (
        <ModelView id={entity.id} label={name} hasModel={hasModel} className="mb-3 items-start!" />
      )}
      {lead}
      {groups
        .filter((group) => group.rows.length > 0)
        .map((group) => (
          <Fragment key={group.title}>
            {group.title !== s.details && <p className="infobox-sub">{group.title}</p>}
            <dl>
              {group.rows.map((row) => {
                const line = (
                  <div key={row.label}>
                    <dt><Hyphenated>{row.label}</Hyphenated></dt>
                    <dd className="tap-links">{row.value}</dd>
                  </div>
                );
                return row.signedIn ? <WhenSignedIn key={row.label}>{line}</WhenSignedIn> : line;
              })}
            </dl>
          </Fragment>
        ))}
      {englishNote && <EnglishNote className="mt-3 border-t border-line-strong pt-3">{englishNote}</EnglishNote>}
    </aside>
  );
}

export function SetCollage({ pieces, label }: { pieces: readonly Entity[]; label: string }) {
  const locale = useLocale() as Locale;
  return (
    <ul
      aria-label={label}
      className={cn(
        "grid w-full max-w-[13rem] gap-2",
        pieces.length === 1 ? "grid-cols-1 max-w-[9.375rem]" : "grid-cols-2",
      )}
    >
      {pieces.map((piece) => (
        <li key={piece.id} className="aspect-square rounded-ctl bg-paper/70 p-1.5">
          <SpecimenArt source={artSource(piece)} label={localize(piece.name, locale)} className="size-full" />
        </li>
      ))}
    </ul>
  );
}

export function OnThisPage({
  items,
  phoneItem,
  className,
}: {
  items: { id: string; title: string }[];
  phoneItem?: { id: string; title: string };
  className?: string;
}) {
  const s = useDetailStrings();
  return (
    <JumpRow
      label={s.onThisPage}
      title={s.onThisPage}
      className={className}
      chips={[
        ...items.map((item) => ({ id: item.id, label: item.title })),
        ...(phoneItem ? [{ id: phoneItem.id, label: phoneItem.title, className: "lg:hidden" }] : []),
      ]}
    />
  );
}

const STATE_CHIP =
  "inline-flex min-h-7 items-center rounded-tag px-[0.6875rem] text-fine font-bold whitespace-nowrap";
const STATE_CHIP_ON = "bg-lantern-wash text-ink";

function StateChips<T extends string>({
  all,
  active,
  labelFor,
  summary,
}: {
  all: readonly T[];
  active: readonly T[];
  labelFor: (option: T) => string;
  summary: string;
}) {
  if (all.every((option) => active.includes(option))) {
    return <span className={cn(STATE_CHIP, STATE_CHIP_ON)}>{summary}</span>;
  }
  return (
    <>
      <span className="sr-only">{summary}</span>
      {all.map((option) => (
        <span
          key={option}
          aria-hidden
          className={cn(
            STATE_CHIP,
            active.includes(option) ? STATE_CHIP_ON : "border-2 border-dashed border-line text-muted",
          )}
        >
          {labelFor(option)}
        </span>
      ))}
    </>
  );
}

export function SeasonChips({ seasons }: { seasons?: readonly Season[] }) {
  const t = useTranslations();
  const active = !seasons || seasons.length === 0 ? SEASONS : seasons;
  return (
    <StateChips
      all={SEASONS}
      active={active}
      labelFor={(season) => t(`season.${season}`)}
      summary={
        active.length === SEASONS.length
          ? t("common.anySeason")
          : active.map((season) => t(`season.${season}`)).join(", ")
      }
    />
  );
}

export function WeatherChips({ weather }: { weather?: readonly Weather[] }) {
  const t = useTranslations();
  const active = !weather || weather.length === 0 ? WEATHERS : weather;
  return (
    <StateChips
      all={WEATHERS}
      active={active}
      labelFor={(kind) => t(`weather.${kind}`)}
      summary={
        active.length === WEATHERS.length
          ? t("common.anyWeather")
          : active.map((kind) => t(`weather.${kind}`)).join(", ")
      }
    />
  );
}

export function SeasonWords({ seasons }: { seasons?: readonly Season[] }) {
  const t = useTranslations();
  if (!seasons || seasons.length === 0 || seasons.length === SEASONS.length)
    return <>{t("common.anySeason")}</>;
  return <>{seasons.map((season) => t(`season.${season}`)).join(", ")}</>;
}

export function WeatherWords({ weather }: { weather?: readonly Weather[] }) {
  const t = useTranslations();
  if (!weather || weather.length === 0 || weather.length === WEATHERS.length)
    return <>{t("common.anyWeather")}</>;
  return <>{weather.map((kind) => t(`weather.${kind}`)).join(", ")}</>;
}

export function TimeWords({ hours }: { hours?: readonly HourRange[] }) {
  const t = useTranslations();
  if (!hours || hours.length === 0) return <>{t("common.allDay")}</>;
  return <span className="tabular-nums">{hours.map(hourRange).join(", ")}</span>;
}

const STRIP_TICKS = [0, 6, 12, 18, 24];

export function HourStrip({ hours }: { hours?: readonly HourRange[] }) {
  const on = (hour: number) =>
    !hours ||
    hours.length === 0 ||
    hours.some(([start, end]) =>
      start <= end ? hour >= start && hour < end : hour >= start || hour < end,
    );
  return (
    <div aria-hidden className="mt-3 max-w-[35rem]">
      <div className="grid grid-cols-[repeat(24,minmax(0,1fr))] gap-0.5">
        {Array.from({ length: 24 }, (_, hour) => (
          <i
            key={hour}
            className={cn("h-[1.375rem] rounded-[5px]", on(hour) ? "bg-hour-on" : "bg-panel-edge")}
          />
        ))}
      </div>
      <div className="mt-0.5 flex justify-between text-micro text-muted tabular-nums">
        {STRIP_TICKS.map((tick) => (
          <span key={tick}>{String(tick).padStart(2, "0")}</span>
        ))}
      </div>
    </div>
  );
}

export function SubHeading({ children, count }: { children: ReactNode; count?: number }) {
  return (
    <h3 className="mt-4 mb-2 flex items-baseline gap-2 first:mt-0">
      {children}
      {count !== undefined && (
        <span className="font-sans text-fine font-bold text-muted tabular-nums">{count}</span>
      )}
    </h3>
  );
}

export function Note({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        "my-4 max-w-[42rem] rounded-panel bg-lantern-wash px-4 py-3 text-small",
        className,
      )}
    >
      {children}
    </p>
  );
}

export function LocalizedField({ field }: { field: Field<Localized> }) {
  const locale = useLocale() as Locale;
  return (
    <FieldValue field={field} addAffordance={false}>
      {(value) => localize(value, locale)}
    </FieldValue>
  );
}

export function PreviewBody({ entity }: { entity: Entity }) {
  const locale = useLocale() as Locale;
  const t = useTranslations();
  const format = useSiteFormatter();
  const birthday = useBirthdayFormat();
  const s = useDetailStrings();
  const type = useTypeLabel(entity);
  const description = localize(entity.description, locale);

  let fact: { label: string; value: ReactNode } | null = null;
  if ("sellPrice" in entity && entity.sellPrice.value !== null) {
    fact = { label: s.sellPrice, value: format.number(entity.sellPrice.value) };
  } else if (entity.kind === "neighbor" && entity.birthday.value) {
    fact = { label: s.birthday, value: birthday(entity.birthday.value) };
  }

  return (
    <div className="on-sheet rounded-panel border-4 border-sheet-border bg-sheet p-3.5 text-left text-base font-semibold shadow-pop">
      <div className="flex items-start gap-3">
        <IconTile entity={artSource(entity)} size="lg" />
        <div className="min-w-0">
          <p className="font-display text-subhead font-extrabold text-ink">
            {localize(entity.name, locale)}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-fine text-muted">
            <Tag>{type}</Tag>
            {entity.kind === "planetoid" && <Tag>{t(`biome.${entity.biome}`)}</Tag>}
            {entity.kind === "critter" && <Rarity rarity={entity.rarity.value} />}
            <FoundTag id={entity.id} kind={entity.kind} />
            {entity.kind === "critter" && <StarsLine id={entity.id} />}
          </div>
        </div>
      </div>
      {description && <p className="mt-3 line-clamp-3 text-small">{description}</p>}
      {fact && (
        <RuledList className="mt-3 text-small">
          <RuledRow label={fact.label} className="border-b-0 pb-0">
            {fact.value}
          </RuledRow>
        </RuledList>
      )}
    </div>
  );
}

const MAX_TILE_FACTS = 2;

export function RelTile({
  entity,
  qty,
  name,
  note,
  facts,
}: {
  entity: Entity;
  qty?: number;
  name?: string;
  note?: ReactNode;
  facts?: readonly ReactNode[];
}) {
  const locale = useLocale() as Locale;
  const full = localize(entity.name, locale);
  const shown = keepClosingQuote(name ?? full);
  const detailed = facts !== undefined && facts.length > 0;
  return (
    <HoverCard card={<PreviewBody entity={entity} />}>
      <Link
        href={entityHref(entity)}
        aria-label={name && !detailed ? full : undefined}
        className="tile tile-lift flex h-full flex-col items-center rounded-[1.125rem]! px-1.5 py-2.5 text-center text-fine leading-tight font-extrabold text-ink"
      >
        <IconTile entity={artSource(entity)} size="lg" className="mb-1.5 size-14" />
        <span className="max-w-full min-w-0 hyphens-auto text-balance [overflow-wrap:anywhere]">
          {name && detailed ? (
            <>
              <span aria-hidden>{shown}</span>
              <span className="sr-only">{full}</span>
            </>
          ) : (
            shown
          )}
        </span>
        {qty !== undefined && (
          <span className="mt-0.5 font-display text-base font-extrabold tabular-nums">×{qty}</span>
        )}
        {note && (
          <span className="mt-1 max-w-full text-micro font-semibold text-balance text-muted hyphens-auto [overflow-wrap:anywhere]">
            {note}
          </span>
        )}
        {facts?.slice(0, MAX_TILE_FACTS).map((fact, at) => (
          <span key={at} className="mt-1 max-w-full text-micro font-semibold text-balance text-muted hyphens-auto [overflow-wrap:anywhere]">
            {fact}
          </span>
        ))}
      </Link>
    </HoverCard>
  );
}

const LONG_NAME = 12;
const EVEN_TILES = 8;

function longestName(entities: readonly Entity[], locale: Locale) {
  return Math.max(
    0,
    ...entities.flatMap((entity) => localize(entity.name, locale).split(/[\s-]+/).map((word) => [...word].length)),
  );
}

export function RelRow({
  entities,
  qty,
  notes,
  facts,
  cutoff,
}: {
  entities: readonly Entity[];
  qty?: Record<string, number>;
  notes?: Record<string, ReactNode>;
  facts?: Record<string, readonly ReactNode[]>;
  cutoff?: number;
}) {
  const locale = useLocale() as Locale;
  const t = useTranslations("cookList");
  const shared = sharedPrefix(entities.map((entity) => localize(entity.name, locale)));
  const longNames = longestName(entities, locale) >= LONG_NAME;
  const shown = cutoff !== undefined && isCut(entities.length, cutoff) ? cutoff : entities.length;
  const evenRows = facts !== undefined && shown === EVEN_TILES;
  const gridClass = cn("rel-grid", evenRows && "lg:grid-cols-4!");
  const tile = (entity: Entity, index: number) => (
    <RelTile
      entity={entity}
      qty={qty?.[entity.id]}
      name={shared?.names[index]}
      note={notes?.[entity.id]}
      facts={facts?.[entity.id]}
    />
  );
  const grid = cutoff !== undefined ? (
    <CutoffList
      cutoff={cutoff}
      showAll={t("showAll", { count: entities.length })}
      className={gridClass}
      itemClassName="min-w-0"
      longNames={longNames}
      items={entities.map((entity, index) => ({ key: entity.id, node: tile(entity, index) }))}
    />
  ) : (
    <ul className={gridClass} data-long={longNames ? "" : undefined}>
      {entities.map((entity, index) => (
        <li key={entity.id} className="min-w-0">
          {tile(entity, index)}
        </li>
      ))}
    </ul>
  );
  if (!shared) return grid;
  return (
    <div className="flex flex-col gap-2">
      <p className="flex items-baseline gap-1.5 font-display text-small font-extrabold text-ink">
        {shared.label}
        <span className="text-fine text-muted tabular-nums">{entities.length}</span>
      </p>
      {grid}
    </div>
  );
}

export function EntityLink({ entity, icon = false, spoken }: { entity: Entity; icon?: boolean; spoken?: Locale }) {
  const own = useLocale() as Locale;
  const locale = spoken ?? own;
  return (
    <HoverCard display="inline" card={<PreviewBody entity={entity} />}>
      <Link
        href={entityHref(entity)}
        className={cn(
          "link tap",
          icon && "inline-flex min-h-11 items-center gap-2 sm:min-h-9",
        )}
      >
        {icon && <IconTile entity={artSource(entity)} size="xs" />}
        {localize(entity.name, locale)}
      </Link>
    </HoverCard>
  );
}

export function EntityLinks({ entities, spoken }: { entities: readonly Entity[]; spoken?: Locale }) {
  const own = useLocale() as Locale;
  const locale = spoken ?? own;
  return (
    <>
      {joinList(
        locale,
        entities.map((entity) => <EntityLink key={entity.id} entity={entity} spoken={locale} />),
      )}
    </>
  );
}

export function PrevNext({ prev, next }: { prev?: Entity | null; next?: Entity | null }) {
  const locale = useLocale() as Locale;
  const s = useDetailStrings();
  if (!prev && !next) return null;
  const item =
    "flex min-h-16 min-w-0 items-center gap-2 rounded-ctl bg-raise px-3 py-2 text-small transition-colors duration-150 hover:bg-peach sm:gap-3 sm:px-4";
  const words = "flex min-w-0 flex-1 flex-col";
  const name = "font-extrabold leading-snug hyphens-auto [overflow-wrap:break-word]";
  return (
    <nav aria-label={s.pager} className="mt-8 grid grid-cols-2 gap-2.5">
      {prev && (
        <Link href={entityHref(prev)} rel="prev" className={item}>
          <IconTile entity={artSource(prev)} size="sm" />
          <span className={words}>
            <span className="flex items-center gap-1.5 text-fine text-muted">
              <Icon name="arrow" className="size-3.5 shrink-0 rotate-180" />
              {s.previous}
            </span>
            <span className={name}><Hyphenated>{localize(prev.name, locale)}</Hyphenated></span>
          </span>
        </Link>
      )}
      {next && (
        <Link href={entityHref(next)} rel="next" className={cn(item, "col-start-2 text-right")}>
          <span className={words}>
            <span className="flex items-center justify-end gap-1.5 text-fine text-muted">
              {s.next}
              <Icon name="arrow" className="size-3.5 shrink-0" />
            </span>
            <span className={name}><Hyphenated>{localize(next.name, locale)}</Hyphenated></span>
          </span>
          <IconTile entity={artSource(next)} size="sm" />
        </Link>
      )}
    </nav>
  );
}
