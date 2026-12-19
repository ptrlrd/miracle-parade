import { ModelView } from "./ModelView";
import { EditTab, HistoryTab } from "@/app/components/contribute/ArticleTabLinks";
import { backendUrl } from "@/lib/backend";
import { Fragment, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { SpecimenArt } from "@/app/components/art/SpecimenArt";
import { FoundTag } from "@/app/components/found";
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
  UnknownSlip,
} from "@/app/components/ui";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { rarityTier } from "@/lib/rarity";
import { typeWithClass } from "@/lib/creature-class";
import { isOmnidexMaterial, omnidexTab } from "@/lib/omnidex-tabs";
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
import { ContentsSpy } from "./ContentsSpy";
import { HoverCard } from "./HoverCard";
import { useDetailStrings } from "./strings";

export function useTypeLabel(entity: Entity): string {
  const t = useTranslations();
  if (entity.kind === "critter") return t(`critterCategory.${entity.category}`);
  if (entity.kind === "neighbor" && entity.role === "npc") return t("detail.npc");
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
  const type = useTypeLabel(entity);
  const segment = entitySegment(entity);
  const crumb = "link relative inline-flex min-h-9 items-center after:absolute after:inset-x-0 after:-inset-y-1";
  const sep = (
    <li aria-hidden className="shrink-0 text-muted">
      ›
    </li>
  );
  return (
    <nav aria-label={s.breadcrumb} className="px-1 pt-3 pb-1.5 text-small text-muted sm:pt-[1.125rem] sm:pb-2">
      <ol className="flex items-center gap-x-1.5">
        <li className="shrink-0">
          <Link href="/" className={crumb}>
            {t("nav.home")}
          </Link>
        </li>
        {sep}
        <li className="shrink-0">
          <Link href={`/${segment}`} className={crumb}>
            {t(sectionTitleKey(segment))}
          </Link>
        </li>
        {segment === "gallery" && (
          <>
            {sep}
            <li className="shrink-0 max-[26rem]:hidden">
              <Link
                href={
                  isOmnidexMaterial(entity)
                    ? "/gallery"
                    : `/gallery?type=${
                        entity.kind === "critter" || entity.kind === "crop" || entity.kind === "forage"
                          ? omnidexTab(entity)
                          : entity.kind
                      }`
                }
                className={crumb}
              >
                {type}
              </Link>
            </li>
            <li aria-hidden className="shrink-0 text-muted max-[26rem]:hidden">
              ›
            </li>
          </>
        )}
        {segment !== "gallery" && sep}
        <li aria-current="page" className="min-w-0 truncate">
          {localize(entity.name, locale)}
        </li>
      </ol>
    </nav>
  );
}

const TAB = "rounded-t-ctl px-3.5 pt-[0.4375rem] pb-[0.5625rem] font-display text-base leading-tight font-extrabold sm:px-[1.125rem]";

function PlannedTab({ label, hint, slip }: { label: string; hint: string; slip: string }) {
  return (
    <span
      aria-disabled="true"
      title={hint}
      className={cn(TAB, "inline-flex cursor-not-allowed items-center gap-1.5 bg-panel-edge text-muted")}
    >
      {label}
      <span
        aria-hidden
        className="rounded-[5px] border-[1.5px] border-dashed border-rule-strong px-1 font-sans text-micro leading-4 font-bold max-sm:hidden"
      >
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
  const link = cn(TAB, "relative bg-panel-edge text-ink after:absolute after:inset-x-0 after:-top-2 after:bottom-0 hover:brightness-105");
  return (
    <div className="on-sheet relative z-[1] -mb-1 flex items-end gap-1.5 px-4 sm:-mb-[5px] sm:px-[1.625rem]">
      <span aria-current="page" className={cn(TAB, "bg-sheet-border text-ink")}>
        {s.tabArticle}
      </span>
      {live ? (
        <HistoryTab entryId={entity.id} label={s.tabHistory} className={link} />
      ) : (
        <PlannedTab label={s.tabHistory} hint={s.tabPlanned} slip={slip} />
      )}
      <div className="ml-auto flex items-end gap-1.5">
        {live ? (
          <EditTab entryId={entity.id} label={s.tabEdit} className={link} />
        ) : (
          <PlannedTab label={s.tabEdit} hint={s.tabPlanned} slip={slip} />
        )}
      </div>
    </div>
  );
}

export interface InfoRow {
  label: string;
  value: ReactNode;
  eng?: string;
  translated?: boolean;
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
  art,
  englishNote,
  className,
}: {
  entity: Entity;
  groups: InfoGroup[];
  hasModel?: boolean;
  lead?: ReactNode;
  art?: ReactNode;
  englishNote?: string;
  className?: string;
}) {
  const locale = useLocale() as Locale;
  const name = localize(entity.name, locale);
  return (
    <aside
      aria-label={name}
      className={cn(
        "infobox overflow-hidden rounded-[1.125rem] border-[3px] border-section-bright bg-panel",
        SECTION_CLASS[KIND_SEGMENT[entity.kind]],
        className,
      )}
    >
      <p
        aria-hidden
        className="bg-section-bright px-4 pt-1.5 pb-2 text-center font-display text-lead leading-tight font-extrabold text-balance text-ink"
      >
        {name}
      </p>
      <div className="px-[1.125rem] pt-3 pb-3">
        {!(entity.kind === "banner" && entity.icon) && (
          <div
            data-tier={entity.kind === "critter" ? (rarityTier(entity.rarity.value) ?? undefined) : undefined}
            className="infobox-pic grid place-items-center p-3 sm:p-5"
          >
            <ModelView id={entity.id} label={name} hasModel={hasModel}>
              {art ?? <SpecimenArt source={artSource(entity)} label={name} className="size-28 lg:size-[9.375rem]" />}
            </ModelView>
          </div>
        )}
        {lead}
        {groups
          .filter((group) => group.rows.length > 0)
          .map((group) => (
            <Fragment key={group.title}>
              <p className="infobox-sub">{group.title}</p>
              <dl>
                {group.rows.map((row) => (
                  <Fragment key={row.label}>
                    <dt>{row.label}</dt>
                    <dd>{row.value}</dd>
                  </Fragment>
                ))}
              </dl>
            </Fragment>
          ))}
        {englishNote && <EnglishNote className="mt-2 border-t-2 border-dashed border-panel-edge pt-2">{englishNote}</EnglishNote>}
      </div>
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

export function Contents({
  items,
  className,
}: {
  items: { id: string; title: string }[];
  className?: string;
}) {
  const s = useDetailStrings();
  return (
    <nav
      aria-label={s.contents}
      className={cn(
        "contents-box block w-full rounded-[1.125rem] bg-panel px-[1.125rem] py-3 text-small lg:overflow-y-auto",
        className,
      )}
    >
      <p className="font-display text-lead font-extrabold">{s.contents}</p>
      <ol className="mt-1 list-decimal pl-5 leading-[1.7] marker:font-bold marker:text-muted">
        {items.map((item) => (
          <li key={item.id}>
            <a href={`#${item.id}`} className="link inline-flex min-h-11 items-center lg:min-h-7">
              {item.title}
            </a>
          </li>
        ))}
      </ol>
      <ContentsSpy ids={items.map((item) => item.id)} />
    </nav>
  );
}

const STATE_CHIP =
  "inline-flex min-h-7 items-center rounded-full border-2 px-[0.6875rem] text-fine font-extrabold whitespace-nowrap";
const STATE_CHIP_ON = "border-section-bright bg-paper text-ink";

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
            active.includes(option) ? STATE_CHIP_ON : "border-dashed border-line text-muted",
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

export function Note({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        "my-3.5 max-w-[42rem] rounded-ctl bg-note px-3.5 py-2.5 text-small",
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

export function RelTile({ entity, qty, name }: { entity: Entity; qty?: number; name?: string }) {
  const locale = useLocale() as Locale;
  const full = localize(entity.name, locale);
  return (
    <HoverCard card={<PreviewBody entity={entity} />}>
      <Link
        href={entityHref(entity)}
        aria-label={name ? full : undefined}
        className="tile tile-lift flex h-full flex-col items-center rounded-[1.125rem]! border-b-4! px-1.5 py-2.5 text-center text-fine leading-tight font-extrabold text-ink"
      >
        <IconTile entity={artSource(entity)} size="lg" className="mb-1.5 size-14" />
        <span className="line-clamp-4 break-words text-balance">{name ?? full}</span>
        {qty !== undefined && (
          <span className="mt-0.5 font-display text-base font-extrabold tabular-nums">×{qty}</span>
        )}
      </Link>
    </HoverCard>
  );
}

export function RelRow({
  entities,
  qty,
}: {
  entities: readonly Entity[];
  qty?: Record<string, number>;
}) {
  const locale = useLocale() as Locale;
  const shared = sharedPrefix(entities.map((entity) => localize(entity.name, locale)));
  const grid = (
    <ul className="rel-grid">
      {entities.map((entity, index) => (
        <li key={entity.id} className="min-w-0">
          <RelTile entity={entity} qty={qty?.[entity.id]} name={shared?.names[index]} />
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

export function EntityLink({ entity, icon = false }: { entity: Entity; icon?: boolean }) {
  const locale = useLocale() as Locale;
  return (
    <HoverCard display="inline" card={<PreviewBody entity={entity} />}>
      <Link
        href={entityHref(entity)}
        className={cn("link", icon && "inline-flex min-h-9 items-center gap-2")}
      >
        {icon && <IconTile entity={artSource(entity)} size="xs" />}
        {localize(entity.name, locale)}
      </Link>
    </HoverCard>
  );
}

export function EntityLinks({ entities }: { entities: readonly Entity[] }) {
  const locale = useLocale() as Locale;
  return (
    <>
      {joinList(
        locale,
        entities.map((entity) => <EntityLink key={entity.id} entity={entity} />),
      )}
    </>
  );
}

export function UnknownNote({ className }: { className?: string }) {
  const s = useDetailStrings();
  return (
    <p className={cn("text-fine leading-6 text-muted", className)}>
      <UnknownSlip className="mr-1.5 align-baseline" />
      {s.unknownNote}
    </p>
  );
}

export function PrevNext({ prev, next }: { prev?: Entity | null; next?: Entity | null }) {
  const locale = useLocale() as Locale;
  const s = useDetailStrings();
  if (!prev && !next) return null;
  const item =
    "flex min-h-14 min-w-0 items-center gap-3 rounded-ctl border-2 border-line bg-chip px-3.5 py-2 text-small transition-colors duration-150 hover:border-line-strong sm:min-h-11 sm:gap-2 sm:rounded-full sm:py-0";
  const words = "flex min-w-0 flex-col sm:flex-row sm:items-baseline sm:gap-2";
  return (
    <nav aria-label={s.pager} className="mt-8 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      {prev && (
        <Link href={entityHref(prev)} rel="prev" className={item}>
          <Icon name="arrow" className="size-4 shrink-0 rotate-180" />
          <span className={words}>
            <span className="text-fine text-muted sm:text-small">{s.previous}</span>
            <span className="line-clamp-2 font-extrabold sm:line-clamp-1">{localize(prev.name, locale)}</span>
          </span>
        </Link>
      )}
      {next && (
        <Link
          href={entityHref(next)}
          rel="next"
          className={cn(item, "justify-end text-right", !prev && "sm:col-start-2")}
        >
          <span className={cn(words, "items-end sm:justify-end")}>
            <span className="text-fine text-muted sm:text-small">{s.next}</span>
            <span className="line-clamp-2 font-extrabold sm:line-clamp-1">{localize(next.name, locale)}</span>
          </span>
          <Icon name="arrow" className="size-4 shrink-0" />
        </Link>
      )}
    </nav>
  );
}
