"use client";

import { useMemo, useState } from "react";
import {
  Bug,
  Fish,
  Gamepad2,
  Gem,
  Shell,
  Sprout,
  Trees,
  Waves,
  type LucideIcon,
} from "lucide-react";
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
  kindKey: string;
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

const KIND_ICON: Record<string, LucideIcon> = {
  Ore: Gem,
  Crop: Sprout,
  "Saltwater Fish": Waves,
  "Freshwater Fish": Fish,
  "Freshwater and Saltwater Fish": Fish,
  Insect: Bug,
  "Shore-Dweller": Shell,
  "Local Specialty": Trees,
  Gameplay: Gamepad2,
};
const SPOTS: [number, number][] = [
  [13, 17],
  [33, 9],
  [53, 19],
  [72, 8],
  [88, 22],
  [78, 45],
  [58, 39],
  [38, 49],
  [17, 44],
  [14, 74],
  [41, 80],
  [68, 73],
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

function Chart({
  islets,
  dimmed,
  picked,
  onPick,
  label,
}: {
  islets: VoyageIslet[];
  dimmed: (islet: VoyageIslet) => boolean;
  picked: string | null;
  onPick: (name: string) => void;
  label: string;
}) {
  const spots = islets.map((_, at) => SPOTS[at % SPOTS.length]);
  return (
    <div
      role="group"
      aria-label={label}
      className="relative aspect-[4/5] w-full overflow-hidden rounded-[1.5rem] bg-[radial-gradient(ellipse_at_30%_20%,var(--ground-mid),var(--ground)_70%)] sm:aspect-[16/9]"
    >
      <svg
        aria-hidden
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 size-full"
      >
        <polyline
          points={spots.map(([x, y]) => `${x},${y + 4}`).join(" ")}
          fill="none"
          stroke="rgb(255 255 255 / 0.28)"
          strokeWidth="1.5"
          strokeDasharray="5 6"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {Array.from({ length: 40 }, (_, at) => (
        <span
          key={at}
          aria-hidden
          className={cn(
            "absolute rounded-full bg-snow/60",
            at % 5 === 0 ? "size-[3px]" : "size-[2px]",
          )}
          style={{
            left: `${(at * 37 + 11) % 100}%`,
            top: `${(at * 53 + 7) % 100}%`,
          }}
        />
      ))}
      {islets.map((islet, at) => {
        const [x, y] = spots[at];
        const Glyph = KIND_ICON[islet.kindKey] ?? Gem;
        const active = picked === islet.name;
        return (
          <button
            key={islet.name}
            type="button"
            aria-pressed={active}
            onClick={() => onPick(islet.name)}
            style={{ left: `${x}%`, top: `${y}%` }}
            className={cn(
              "group/spot absolute flex w-[23%] -translate-x-1/2 cursor-pointer flex-col items-center gap-1 text-center transition-opacity duration-150 sm:w-[15%]",
              dimmed(islet) && "opacity-30",
            )}
          >
            <span
              className={cn(
                "flex size-10 items-center justify-center rounded-full border-[3px] text-ink transition-transform duration-150 group-hover/spot:-translate-y-0.5 sm:size-12",
                active ? "border-snow bg-action" : "border-snow/70 bg-paper",
              )}
            >
              <Glyph
                aria-hidden
                className="size-5 sm:size-6"
                strokeWidth={2.2}
              />
            </span>
            <span
              className={cn(
                "line-clamp-2 rounded-md px-1 text-micro leading-[1.15] font-extrabold text-snow",
                active && "bg-snow/15",
              )}
            >
              {islet.name}
            </span>
          </button>
        );
      })}
    </div>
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
  const [view, setView] = useState<"chart" | "list">("chart");
  const [picked, setPicked] = useState<string | null>(null);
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

  const chosen =
    zone.islets.find((islet) => islet.name === picked) ?? shown[0] ?? null;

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

      <div className="flex gap-1.5">
        {(["chart", "list"] as const).map((entry) => (
          <button
            key={entry}
            type="button"
            aria-pressed={view === entry}
            onClick={() => setView(entry)}
            className={chip(view === entry)}
          >
            {t(`view.${entry}`)}
          </button>
        ))}
      </div>

      {view === "chart" ? (
        <>
          <Chart
            islets={zone.islets}
            dimmed={(islet) => !shown.includes(islet)}
            picked={chosen?.name ?? null}
            onPick={setPicked}
            label={zone.title}
          />
          <p className="text-fine text-muted">{t("chartNote")}</p>
          {chosen && (
            <ul>
              <Islet islet={chosen} />
            </ul>
          )}
        </>
      ) : shown.length === 0 ? (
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
