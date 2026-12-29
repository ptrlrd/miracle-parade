import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { MapPin } from "lucide-react";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { localize } from "@/lib/localize";
import { sameSitePath } from "@/lib/visible-path";
import { NAMED_TREES, type NamedRef, type Where, type Whereabouts, type WhereRole } from "@/lib/where";
import type { Entity } from "@/types/game-data";
import { PartTable } from "./data-sections";
import { OreCalculator } from "./OreCalculator";
import { EntityLink, joinList, RelRow } from "./sections";

export type WhereEntities = ReadonlyMap<string, Entity>;

const entityOf = (named: NamedRef, entities: WhereEntities): Entity | undefined =>
  named.ref ? entities.get(named.ref.id) : undefined;

function Name({ named, entities, icon }: { named: NamedRef; entities: WhereEntities; icon?: boolean }) {
  const locale = useLocale() as Locale;
  const entity = entityOf(named, entities);
  return entity ? <EntityLink entity={entity} icon={icon} /> : <>{localize(named.name, locale)}</>;
}

export function Names({ list, entities }: { list: readonly NamedRef[]; entities: WhereEntities }) {
  const locale = useLocale() as Locale;
  return <>{joinList(locale, list.map((named, at) => <Name key={at} named={named} entities={entities} />))}</>;
}

function PlaceLine({ found, entities }: { found: Whereabouts; entities: WhereEntities }) {
  const t = useTranslations("where");
  if (found.status === "unknown") return <>{t("unknown")}</>;
  if (found.status === "islets-unnamed") return <>{t("unnamed")}</>;
  return <Names list={[...found.places, ...found.planets]} entities={entities} />;
}

export function ShowOnMap({ href, label }: { href: string; label?: string }) {
  const t = useTranslations("where");
  return (
    <Link href={href} className="link inline-flex min-h-11 items-center gap-1.5 text-small font-extrabold">
      <MapPin aria-hidden className="size-4 flex-none" strokeWidth={2.4} />
      {label ?? t("showMap")}
    </Link>
  );
}

const SMALLER = "block text-lead leading-snug";

export function WhereCard({ role, where, entities }: { role: WhereRole; where: Where; entities: WhereEntities }) {
  const t = useTranslations("where");
  const sources = where.droppedBy;
  const mapPath = where.mapPath ? sameSitePath(where.mapPath) : null;
  if (role === "wood" && sources.length > NAMED_TREES) {
    return (
      <a href="#where" className="link inline-flex min-h-11 items-center">
        {t("kinds", { count: sources.length })}
      </a>
    );
  }
  if (role === "wood" && sources.length > 1) {
    return (
      <>
        <span className={SMALLER}>
          <Names list={sources} entities={entities} />
        </span>
        <a href="#where" className="link inline-flex min-h-11 items-center text-small font-extrabold">
          {t("seeEach")}
        </a>
      </>
    );
  }
  return (
    <>
      {role === "wood" && (
        <span className="block">
          <Names list={sources} entities={entities} />
        </span>
      )}
      <span className={SMALLER}>
        <PlaceLine found={where} entities={entities} />
      </span>
      {mapPath && <ShowOnMap href={mapPath} />}
    </>
  );
}

function Places({ found, entities }: { found: Whereabouts; entities: WhereEntities }) {
  const locale = useLocale() as Locale;
  const pages = found.places.flatMap((place) => entityOf(place, entities) ?? []);
  const unlinked = [...found.places.filter((place) => !entityOf(place, entities)), ...found.planets];
  if (pages.length === 0) {
    return (
      <p>
        <PlaceLine found={found} entities={entities} />
      </p>
    );
  }
  const zones = Object.fromEntries(
    found.places.flatMap((place) => (place.ref ? [[place.ref.id, localize(place.zone.title, locale)]] : [])),
  );
  return (
    <>
      <RelRow entities={pages} notes={zones} />
      {unlinked.length > 0 && (
        <p className="mt-2">
          <Names list={unlinked} entities={entities} />
        </p>
      )}
    </>
  );
}

function Chance({ chance }: { chance: number | null }) {
  const t = useTranslations("where");
  const format = useSiteFormatter();
  if (chance === null) return null;
  return (
    <span className="text-small text-muted tabular-nums">
      {t("perDrop", { chance: format.number(chance, { maximumFractionDigits: 2 }) })}
    </span>
  );
}

function NamedRow({ named, entities, chance, children }: {
  named: NamedRef;
  entities: WhereEntities;
  chance: number | null;
  children?: ReactNode;
}) {
  return (
    <li className="border-b border-line py-2 first:pt-0 last:border-b-0">
      <div className="flex min-h-11 flex-wrap items-center gap-x-3 font-display font-extrabold">
        <Name named={named} entities={entities} icon />
        <Chance chance={chance} />
      </div>
      {children}
    </li>
  );
}

export function TreeRows({ where, entities }: { where: Where; entities: WhereEntities }) {
  const compact = where.droppedBy.length > NAMED_TREES;
  return (
    <ul className="max-w-[44rem]">
      {where.droppedBy.map((source, at) => (
        <NamedRow key={at} named={source} entities={entities} chance={source.chance}>
          {compact ? (
            <p className="text-small">
              <PlaceLine found={source} entities={entities} />
            </p>
          ) : (
            <Places found={source} entities={entities} />
          )}
        </NamedRow>
      ))}
    </ul>
  );
}

export function GrowsHere({ where, entities }: { where: Where; entities: WhereEntities }) {
  return (
    <div id="rel-onIslets" className="scroll-mt-[calc(var(--jump-height,3rem)+3rem)]">
      <Places found={where} entities={entities} />
    </div>
  );
}

export function DropRows({ where, entities }: { where: Where; entities: WhereEntities }) {
  return (
    <ul className="max-w-[35rem]">
      {where.drops.map((drop, at) => (
        <NamedRow key={at} named={drop} entities={entities} chance={drop.chance} />
      ))}
    </ul>
  );
}

export interface ShakenRow {
  key: string;
  name: ReactNode;
  chance: string;
  dishes: number;
}

export function ShakenRows({ rows }: { rows: readonly ShakenRow[] }) {
  const t = useTranslations("where");
  return (
    <ul className="max-w-[35rem]">
      {rows.map((row) => (
        <li key={row.key} className="border-b border-line py-2 first:pt-0 last:border-b-0">
          <div className="flex min-h-11 flex-wrap items-center gap-x-3 font-display font-extrabold">
            {row.name}
            {row.chance && <span className="text-small text-muted tabular-nums">{row.chance}</span>}
          </div>
          {row.dishes > 0 && <p className="text-small text-muted">{t("usedInDishes", { count: row.dishes })}</p>}
        </li>
      ))}
    </ul>
  );
}

export interface DepositLabels {
  deposit: string;
  chance: string;
  times: string;
}

export function MinedHere({ where, entities, labels }: {
  where: Where;
  entities: WhereEntities;
  labels: DepositLabels;
}) {
  const locale = useLocale() as Locale;
  const format = useSiteFormatter();
  const deposits = where.droppedBy.flatMap((source, at) =>
    source.chance !== null && source.times !== null && source.chance > 0 && source.times > 0
      ? [{ key: String(at), name: localize(source.name, locale), chance: source.chance, hits: source.times }]
      : [],
  );
  return (
    <>
      {where.status !== "unknown" && <GrowsHere where={where} entities={entities} />}
      <div className="mt-4 max-w-[35rem] first:mt-0">
        <PartTable
          columns={[{ label: labels.deposit }, { label: labels.chance, number: true }, { label: labels.times, number: true }]}
          rows={where.droppedBy.map((source) => [
            localize(source.name, locale),
            source.chance === null
              ? ""
              : format.number(source.chance / 100, { style: "percent", maximumFractionDigits: 2 }),
            source.times === null ? "" : format.number(source.times),
          ])}
        />
      </div>
      {deposits.length > 0 && <OreCalculator deposits={deposits} />}
    </>
  );
}
