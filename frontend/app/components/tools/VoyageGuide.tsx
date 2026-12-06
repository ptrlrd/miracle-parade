"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { IconTile, TextInput } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import type { ArtSource } from "@/lib/placeholder-art";

export interface VoyageThing {
  name: string;
  href?: string;
  art?: ArtSource;
}

export interface VoyageIslet {
  name: string;
  kind: string;
  unlock: string;
  tiers: number[];
  creatures: VoyageThing[];
  specialties: VoyageThing[];
  skill: string;
  companions: (VoyageThing & { level: string })[];
}

export interface VoyageZone {
  id: string;
  title: string;
  islets: VoyageIslet[];
}

export interface VoyageEncounter {
  name: string;
  galaxy: string;
  neighbors: VoyageThing[];
}

const TIER_TONE = [
  "var(--panel-edge)",
  "color-mix(in srgb, var(--starsea-bright) 45%, var(--paper))",
  "var(--starsea-bright)",
  "var(--action)",
];

function chip(active: boolean): string {
  return cn(
    "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border-2 px-3 text-fine font-extrabold transition-colors duration-150",
    active
      ? "border-ink bg-ink text-paper"
      : "border-line bg-chip text-ink hover:border-line-strong",
  );
}

function Name({ thing }: { thing: VoyageThing }) {
  return thing.href ? (
    <Link href={thing.href} className="link">
      {thing.name}
    </Link>
  ) : (
    <>{thing.name}</>
  );
}

function Tiers({ tiers }: { tiers: number[] }) {
  const t = useTranslations("voyage");
  return (
    <div>
      <div
        className="flex h-2.5 w-full max-w-md overflow-hidden rounded-full"
        aria-hidden
      >
        {tiers.map((share, at) => (
          <span
            key={at}
            style={{
              width: `${share}%`,
              background: TIER_TONE[at] ?? TIER_TONE[3],
            }}
          />
        ))}
      </div>
      <p className="mt-1 flex flex-wrap gap-x-3 text-fine tabular-nums">
        {tiers.map((share, at) => (
          <span key={at}>
            <span className="text-muted">{t("tier", { n: at + 1 })}</span>{" "}
            <span className="font-extrabold">{share}%</span>
          </span>
        ))}
      </p>
    </div>
  );
}

function Part({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <h4 className="mb-1 text-fine font-extrabold text-(--section-text)">
        {label}
      </h4>
      {children}
    </div>
  );
}

function Islet({ islet }: { islet: VoyageIslet }) {
  const t = useTranslations("voyage");
  return (
    <li className="flex flex-col gap-3 border-b-2 border-dashed border-line py-4 first:pt-0 last:border-b-0">
      <div>
        <h3 className="font-display text-subhead font-extrabold">
          {islet.name}
        </h3>
        <p className="text-small text-muted">
          {islet.kind} · {islet.unlock}
        </p>
      </div>
      {islet.tiers.length > 0 && (
        <Part label={t("tiers")}>
          <Tiers tiers={islet.tiers} />
        </Part>
      )}
      {islet.creatures.length > 0 && (
        <Part label={t("creatures")}>
          <ul className="grid grid-cols-5 gap-x-1.5 gap-y-2.5 sm:grid-cols-8 lg:grid-cols-12">
            {islet.creatures.map((creature) => (
              <li
                key={creature.name}
                className="min-w-0 text-center text-micro leading-[1.15] font-bold"
              >
                <IconTile entity={creature.art} size="fill" className="mb-1" />
                <span className="line-clamp-2 break-words">
                  <Name thing={creature} />
                </span>
              </li>
            ))}
          </ul>
        </Part>
      )}
      {islet.specialties.length > 0 && (
        <Part label={t("specialties")}>
          <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-small font-bold">
            {islet.specialties.map((item) => (
              <li key={item.name} className="inline-flex items-center gap-1.5">
                {item.art && <IconTile entity={item.art} size="xs" />}
                <Name thing={item} />
              </li>
            ))}
          </ul>
        </Part>
      )}
      {islet.companions.length > 0 && (
        <Part label={t("companions", { skill: islet.skill })}>
          <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-small font-bold">
            {islet.companions.map((neighbor) => (
              <li
                key={neighbor.name}
                className="inline-flex items-center gap-1.5"
              >
                {neighbor.art && <IconTile entity={neighbor.art} size="xs" />}
                <Name thing={neighbor} />
                <span className="font-normal text-muted">{neighbor.level}</span>
              </li>
            ))}
          </ul>
        </Part>
      )}
    </li>
  );
}

export function VoyageGuide({
  zones,
  encounters,
}: {
  zones: VoyageZone[];
  encounters: VoyageEncounter[];
}) {
  const t = useTranslations("voyage");
  const [zoneId, setZoneId] = useState(zones[0].id);
  const [kind, setKind] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const zone = zones.find((entry) => entry.id === zoneId) ?? zones[0];
  const kinds = useMemo(
    () => [...new Set(zone.islets.map((islet) => islet.kind))],
    [zone],
  );
  const needle = query.trim().toLowerCase();
  const shown = zone.islets.filter(
    (islet) =>
      (!kind || islet.kind === kind) &&
      (!needle ||
        islet.name.toLowerCase().includes(needle) ||
        [...islet.creatures, ...islet.specialties].some((thing) =>
          thing.name.toLowerCase().includes(needle),
        )),
  );

  return (
    <div className="flex flex-col gap-4">
      <div
        role="tablist"
        aria-label={t("zones")}
        className="flex flex-wrap gap-1.5"
      >
        {zones.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={entry.id === zone.id}
            onClick={() => {
              setZoneId(entry.id);
              setKind(null);
            }}
            className={chip(entry.id === zone.id)}
          >
            {entry.title}
            <span className="tabular-nums opacity-75">
              {entry.islets.length}
            </span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <TextInput
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("filter")}
          aria-label={t("filter")}
          className="mr-1.5 max-w-64"
        />
        <button
          type="button"
          aria-pressed={kind === null}
          onClick={() => setKind(null)}
          className={chip(kind === null)}
        >
          {t("allKinds")}
        </button>
        {kinds.map((entry) => (
          <button
            key={entry}
            type="button"
            aria-pressed={kind === entry}
            onClick={() => setKind(kind === entry ? null : entry)}
            className={chip(kind === entry)}
          >
            {entry}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="text-muted">{t("noMatch")}</p>
      ) : (
        <ul>
          {shown.map((islet) => (
            <Islet key={islet.name} islet={islet} />
          ))}
        </ul>
      )}

      {encounters.length > 0 && (
        <section
          aria-labelledby="voyage-encounters"
          className="border-t-[3px] border-dotted border-line pt-4"
        >
          <h2 id="voyage-encounters">{t("encounters")}</h2>
          <p className="mt-1 max-w-[68ch] text-small text-muted">
            {t("encountersLead")}
          </p>
          <ul className="mt-2.5 grid gap-x-6 sm:grid-cols-2">
            {encounters.map((encounter) => (
              <li
                key={encounter.name}
                className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b-2 border-dashed border-line py-2"
              >
                <span className="font-display font-extrabold">
                  {encounter.name}
                </span>
                <span className="text-small text-muted">
                  {encounter.galaxy}
                </span>
                <span className="ml-auto inline-flex items-center gap-1.5 text-small font-bold">
                  {encounter.neighbors.map((neighbor) => (
                    <span
                      key={neighbor.name}
                      className="inline-flex items-center gap-1.5"
                    >
                      {neighbor.art && (
                        <IconTile entity={neighbor.art} size="xs" />
                      )}
                      <Name thing={neighbor} />
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
