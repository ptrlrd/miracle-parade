"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
} from "react";
import {
  Anchor,
  Bug,
  Fish,
  Gamepad2,
  Gem,
  MapPin,
  Shell,
  Sprout,
  Trees,
  Waves,
  type LucideIcon,
} from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import {
  Button,
  EmptyState,
  IconTile,
  LeafHeading,
  ScrollFade,
  Segmented,
  TextInput,
  chipClasses,
} from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { TierInfoButton, TierInfoProvider } from "@/app/components/tools/VoyageTierInfo";
import { Hyphenated } from "@/app/components/ui/Hyphenated";
import { cn } from "@/lib/cn";
import type { ArtSource } from "@/lib/placeholder-art";
import { VOYAGE_ART_URL } from "@/lib/site";
import { clipPath, fitLabels, hitAreas, measuredClashes, squareAround } from "@/lib/voyage-hit";
import {
  findItem,
  growsItem,
  matchesQuery,
  otherZonesWith,
  thingSlug,
  type ItemMatch,
  type VoyageItem,
} from "@/lib/voyage-item";
import { labelNames } from "@/lib/voyage-names";
import { hasMeasuredSpots } from "@/lib/voyage-spots";

export interface VoyageThing {
  name: string;
  href?: string;
  art?: ArtSource;
}

export interface VoyageIslet {
  name: string;
  href?: string;
  mapped?: boolean;
  kind: string;
  kindKey: string;
  id: number | null;
  icon: string;
  spot: [number, number] | null;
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
  map: { name: string; ratio: number; station: [number, number] } | null;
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

function Name({ thing }: { thing: VoyageThing }) {
  return thing.href ? (
    <Link href={thing.href} className="link tap">
      {thing.name}
    </Link>
  ) : (
    <>{thing.name}</>
  );
}

function CreatureTile({ creature }: { creature: VoyageThing }) {
  const body = (
    <>
      <IconTile entity={creature.art} size="fill" className="mb-1" />
      <span className="block hyphens-auto [overflow-wrap:anywhere]">
        <Hyphenated>{creature.name}</Hyphenated>
      </span>
    </>
  );
  return creature.href ? (
    <Link href={creature.href} className="link block">
      {body}
    </Link>
  ) : (
    body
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
  aside,
  children,
}: {
  label: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="text-fine font-extrabold text-lantern-text">{label}</h3>
        {aside}
      </div>
      {children}
    </div>
  );
}


function Islet({
  islet,
  sharedWith,
  marked,
  layout,
}: {
  islet: VoyageIslet;
  sharedWith: string[];
  marked?: ReadonlySet<string>;
  layout: "side" | "row";
}) {
  const t = useTranslations("voyage");
  const format = useFormatter();
  const row = layout === "row";
  const picture = VOYAGE_ART_URL && islet.id !== null;
  return (
    <article
      className={cn(
        "flex flex-col gap-3",
        row && picture && "md:grid md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] md:items-start md:gap-5",
      )}
    >
      {picture && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`${VOYAGE_ART_URL}/islet-${islet.id}.webp`}
          alt={islet.name}
          loading="lazy"
          className={cn(
            "aspect-video w-full rounded-[1.25rem] object-cover",
            row ? "max-w-xl" : "max-h-48",
          )}
        />
      )}
      <div className="flex min-w-0 flex-col gap-3">
        <div>
          <h2 className="font-display text-subhead font-extrabold">
            {islet.href ? (
              <Link href={islet.href} className="link tap text-ink!">
                {islet.name}
              </Link>
            ) : (
              islet.name
            )}
          </h2>
          <p className="text-small text-muted">
            {islet.kind} · {islet.unlock}
          </p>
          {islet.href && islet.mapped && (
            <Link
              href={`${islet.href}#map`}
              className="link inline-flex min-h-11 items-center gap-1.5 text-small font-extrabold"
            >
              <MapPin aria-hidden className="size-4 flex-none" strokeWidth={2.4} />
              {t("isletMap")}
            </Link>
          )}
        </div>
        {islet.tiers.length > 0 && (
          <Part
            label={t("tiers")}
          >
            <Tiers tiers={islet.tiers} />
          </Part>
        )}
        {islet.creatures.length > 0 && (
          <Part label={t("creatures")}>
            <ul
              className={cn(
                "grid grid-cols-4 gap-x-1.5 gap-y-2.5",
                row ? "sm:grid-cols-8 lg:grid-cols-10" : "sm:grid-cols-8 lg:grid-cols-5",
              )}
            >
              {islet.creatures.map((creature) => (
                <li
                  key={creature.name}
                  className="min-w-0 text-center text-micro leading-[1.15] font-bold"
                >
                  <CreatureTile creature={creature} />
                </li>
              ))}
            </ul>
            {sharedWith.length > 0 && (
              <p className="mt-1.5 text-fine text-muted">
                {t("sameCreatures", { islets: format.list(sharedWith, { type: "conjunction" }) })}
              </p>
            )}
          </Part>
        )}
        {islet.specialties.length > 0 && (
          <Part label={t("specialties")}>
            <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-small font-bold">
              {islet.specialties.map((item) => (
                <li
                  key={item.name}
                  className={cn(
                    "inline-flex items-center gap-1.5",
                    marked?.has(thingSlug(item) ?? "") && "rounded-tag bg-lantern-wash px-2 py-0.5",
                  )}
                >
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
                <li key={neighbor.name} className="inline-flex items-center gap-1.5">
                  {neighbor.art && <IconTile entity={neighbor.art} size="xs" />}
                  <Name thing={neighbor} />
                  <span className="font-normal text-muted">{neighbor.level}</span>
                </li>
              ))}
            </ul>
          </Part>
        )}
      </div>
    </article>
  );
}

const SEA =
  "relative w-full overflow-hidden rounded-[1.5rem] bg-[radial-gradient(ellipse_at_50%_45%,var(--night-sea-mid),var(--night-sea)_75%)]";

function Stars() {
  return Array.from({ length: 40 }, (_, at) => (
    <span
      key={at}
      aria-hidden
      className={cn(
        "absolute rounded-full bg-night-sea-ink/50",
        at % 5 === 0 ? "size-[3px]" : "size-[2px]",
      )}
      style={{
        left: `${(at * 37 + 11) % 100}%`,
        top: `${(at * 53 + 7) % 100}%`,
      }}
    />
  ));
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
    <div role="group" aria-label={label} className={cn(SEA, "aspect-[4/5] sm:aspect-[16/9]")}>
      <svg
        aria-hidden
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 size-full text-night-sea-muted"
      >
        <polyline
          points={spots.map(([x, y]) => `${x},${y + 4}`).join(" ")}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.35"
          strokeWidth="1.5"
          strokeDasharray="5 6"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <Stars />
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
                active ? "border-night-sea-ink bg-highlight" : "border-night-sea-ink/70 bg-paper",
              )}
            >
              <Glyph aria-hidden className="size-5 sm:size-6" strokeWidth={2.2} />
            </span>
            <span
              className={cn(
                "line-clamp-2 rounded-md px-1 text-micro leading-[1.15] font-extrabold text-night-sea-ink",
                active && "bg-night-sea-ink/15",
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

let measureContext: CanvasRenderingContext2D | null | undefined;

function textMeasurer(face: string | null, fontPx: number): (text: string) => number {
  if (!face) return (text) => text.length * fontPx * 0.6;
  measureContext ??= document.createElement("canvas").getContext("2d");
  const context = measureContext;
  if (!context) return (text) => text.length * fontPx * 0.6;
  const [weight, family] = face.split("|");
  context.font = `${weight} ${fontPx}px ${family}`;
  return (text) => context.measureText(text).width;
}

const MEASURE_SLACK = 1.07;
const ZONE_BOX = "relative mx-auto w-full max-w-[46rem]";
const ROOMY = "(min-width: 40rem)";
const DEFAULT_WIDTH = 320;

function useBox(ratio: number) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  const [roomy, setRoomy] = useState(false);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const query = window.matchMedia(ROOMY);
    const read = () => {
      setWidth(element.getBoundingClientRect().width || DEFAULT_WIDTH);
      setRoomy(query.matches);
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(element);
    query.addEventListener("change", read);
    return () => {
      observer.disconnect();
      query.removeEventListener("change", read);
    };
  }, [ratio]);
  return { box, width, height: width / ratio, roomy };
}

function ZoneMap({
  zone,
  dimmed,
  picked,
  onPick,
  note,
}: {
  zone: VoyageZone & {
    map: { name: string; ratio: number; station: [number, number] };
  };
  dimmed: (islet: VoyageIslet) => boolean;
  picked: string | null;
  onPick: (name: string) => void;
  note: string;
}) {
  const t = useTranslations("voyage");
  const { box, width, height, roomy } = useBox(zone.map.ratio);
  const [hot, setHot] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [choosing, setChoosing] = useState<string | null>(null);
  const [face, setFace] = useState<string | null>(null);
  const chooser = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const read = () => {
      const label = box.current?.querySelector("[data-label]");
      if (!label) return;
      const style = getComputedStyle(label);
      setFace(`${style.fontWeight}|${style.fontFamily}`);
    };
    read();
    document.fonts.ready.then(read);
  }, [box, zone.id]);

  const shown = useMemo(() => labelNames(zone.islets.map((islet) => islet.name)), [zone]);
  const fit = useMemo(() => {
    const fontPx = roomy ? 15 : 13.5;
    const spots = zone.islets.flatMap((islet) =>
      islet.spot
        ? [{ id: islet.name, text: shown.get(islet.name) ?? islet.name, x: islet.spot[0], y: islet.spot[1] }]
        : [],
    );
    return fitLabels(spots, width, height, {
      fontPx,
      iconPx: roomy ? 44 : 36,
      stationPx: roomy ? 36 : 32,
      maxWidth: width * (roomy ? 0.2 : 0.26),
      station: { x: zone.map.station[0] * width, y: zone.map.station[1] * height },
      measureFor: (size) => {
        const measure = textMeasurer(face, size);
        return (text) => measure(text) * MEASURE_SLACK;
      },
    });
  }, [zone, shown, width, height, roomy, face]);
  const placed = fit.placed;
  const [crowded, setCrowded] = useState<{ fit: typeof fit; ids: ReadonlySet<string> } | null>(null);
  const crowdedIds = crowded?.fit === fit ? crowded.ids : null;
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const origin = element.getBoundingClientRect();
    const items = [...element.querySelectorAll<HTMLElement>("[data-label]")].flatMap((label) => {
      const text = label.firstElementChild;
      const id = label.dataset.label;
      if (!text || !id || getComputedStyle(label).display === "none") return [];
      const rect = text.getBoundingClientRect();
      return [
        {
          id,
          rect: {
            left: rect.left - origin.left,
            top: rect.top - origin.top,
            right: rect.right - origin.left,
            bottom: rect.bottom - origin.top,
          },
        },
      ];
    });
    const ids = measuredClashes(
      items,
      fit.placed.map((item) => item.center),
      fit.metrics.iconPx,
      origin.width,
      origin.height,
      squareAround(
        { x: zone.map.station[0] * origin.width, y: zone.map.station[1] * origin.height },
        fit.stationPx,
      ),
    );
    setCrowded({ fit, ids });
  }, [fit, box, zone.map.station]);
  const areas = useMemo(() => hitAreas(placed), [placed]);
  const isletsByName = useMemo(
    () => new Map(zone.islets.map((islet) => [islet.name, islet])),
    [zone],
  );
  const unplaced = useMemo(() => zone.islets.filter((islet) => !islet.spot), [zone]);
  const iconSize = fit.metrics.iconPx;
  const open = areas.find((area) => area.key === choosing) ?? null;

  useEffect(() => {
    if (!open) return;
    chooser.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const away = (event: PointerEvent) => {
      const target = event.target as Node;
      if (chooser.current?.contains(target) || opener.current?.contains(target)) return;
      setChoosing(null);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  function closeChooser() {
    setChoosing(null);
    opener.current?.focus();
  }

  return (
    <div role="group" aria-label={zone.title} className={cn(SEA, "p-[4%]")}>
      <Stars />
      <div ref={box} className={ZONE_BOX} style={{ aspectRatio: zone.map.ratio }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`${VOYAGE_ART_URL}/map-${zone.map.name}.webp`}
          alt=""
          className="absolute inset-0 size-full object-contain drop-shadow-[0_0_14px_var(--starsea-bright)]"
        />
        <span
          aria-hidden
          style={{
            left: `${zone.map.station[0] * 100}%`,
            top: `${zone.map.station[1] * 100}%`,
            width: fit.stationPx,
            height: fit.stationPx,
          }}
          className="absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-highlight text-highlight-ink ring-[3px] ring-night-sea-ink/80"
        >
          <Anchor className="size-[60%]" strokeWidth={2.4} />
        </span>
        {placed.map((spot) => {
          const islet = isletsByName.get(spot.id);
          if (!islet) return null;
          const active = picked === islet.name;
          const lit = [hot, focused].some((key) => key?.split("|").includes(spot.id));
          const wraps = spot.label.bottom - spot.label.top > fit.metrics.fontPx * 1.6;
          const labelShown = !fit.hidden.has(spot.id) && !crowdedIds?.has(spot.id);
          return (
            <div
              key={islet.name}
              aria-hidden
              className={cn(
                "pointer-events-none absolute inset-0 transition-opacity duration-150",
                dimmed(islet) && "opacity-30",
              )}
            >
              <span
                style={{
                  left: spot.center.x,
                  top: spot.center.y,
                  width: iconSize,
                  height: iconSize,
                }}
                className={cn(
                  "absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full transition-transform duration-150",
                  lit && "-translate-y-[calc(50%+2px)]",
                  active && "bg-highlight ring-[3px] ring-night-sea-ink",
                  focused?.split("|").includes(spot.id) &&
                    "outline-2 outline-offset-2 outline-night-sea-ink",
                )}
              >
                {islet.icon ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`${VOYAGE_ART_URL}/${islet.icon}.png`}
                    alt=""
                    className="size-[82%] object-contain drop-shadow-[0_1px_2px_var(--night-sea)]"
                  />
                ) : null}
              </span>
              <span
                data-label={spot.id}
                style={{
                  left: spot.label.left,
                  top: spot.label.top,
                  width: spot.label.right - spot.label.left,
                  height: spot.label.bottom - spot.label.top,
                  fontSize: fit.metrics.fontPx,
                }}
                className={cn(
                  "absolute flex justify-center text-center font-display leading-[1.1] font-extrabold text-night-sea-ink [text-shadow:0_1px_3px_var(--night-sea),0_0_8px_var(--night-sea)]",
                  !labelShown && "hidden",
                  spot.side.startsWith("above")
                    ? "items-end"
                    : spot.side.startsWith("below")
                      ? "items-start"
                      : "items-center",
                  !wraps && "whitespace-nowrap",
                )}
              >
                <span className={cn("px-0.5", wraps && "line-clamp-2")}>{shown.get(islet.name) ?? islet.name}</span>
              </span>
            </div>
          );
        })}
        {areas.map((area) => {
          const members = area.members.map((member) => member.id);
          const style = {
            left: area.rect.left,
            top: area.rect.top,
            width: area.rect.right - area.rect.left,
            height: area.rect.bottom - area.rect.top,
            clipPath: clipPath(area),
          };
          const events = {
            onPointerEnter: () => setHot(area.key),
            onPointerLeave: () => setHot(null),
            onFocus: (event: FocusEvent<HTMLButtonElement>) =>
              setFocused(event.currentTarget.matches(":focus-visible") ? area.key : null),
            onBlur: () => setFocused(null),
          };
          const className = "absolute cursor-pointer touch-manipulation bg-transparent outline-none";
          if (members.length === 1) {
            return (
              <button
                key={area.key}
                type="button"
                aria-label={members[0]}
                aria-pressed={picked === members[0]}
                onClick={() => onPick(members[0])}
                style={style}
                className={className}
                {...events}
              />
            );
          }
          return (
            <button
              key={area.key}
              ref={choosing === area.key ? opener : undefined}
              type="button"
              aria-label={t("chooser.open", {
                islets: members.map(shortName).join(", "),
              })}
              aria-haspopup="dialog"
              aria-expanded={choosing === area.key}
              onClick={(event) => {
                opener.current = event.currentTarget;
                setChoosing(choosing === area.key ? null : area.key);
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") closeChooser();
              }}
              style={style}
              className={className}
              {...events}
            />
          );
        })}
        {open && (
          <div
            ref={chooser}
            role="dialog"
            aria-label={t("chooser.title")}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.stopPropagation();
                closeChooser();
              }
            }}
            style={{
              left: Math.min(Math.max(open.center.x, 80), Math.max(width - 80, 80)),
              top: open.rect.bottom + 4,
            }}
            className="absolute z-drop flex w-40 -translate-x-1/2 flex-col rounded-ctl bg-paper p-1 text-ink shadow-pop"
          >
            {open.members.map((member) => (
              <button
                key={member.id}
                type="button"
                onClick={() => {
                  onPick(member.id);
                  closeChooser();
                }}
                className="min-h-11 cursor-pointer rounded-tag px-3 text-start text-small font-bold hover:bg-highlight"
              >
                {member.id}
              </button>
            ))}
          </div>
        )}
      </div>
      {unplaced.length > 0 && (
        <div className="relative mt-3 flex flex-col gap-1.5">
          <p className="text-fine font-bold text-night-sea-muted">{t("unplaced")}</p>
          <ul className="flex flex-wrap gap-1.5">
            {unplaced.map((islet) => (
              <li key={islet.name}>
                <button
                  type="button"
                  aria-pressed={picked === islet.name}
                  onClick={() => onPick(islet.name)}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-center gap-1.5 rounded-tag px-2.5 text-small font-bold text-night-sea-ink ring-1 ring-night-sea-ink/40 transition-opacity duration-150",
                    picked === islet.name && "bg-highlight text-highlight-ink ring-0",
                    dimmed(islet) && "opacity-30",
                  )}
                >
                  {islet.icon ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`${VOYAGE_ART_URL}/${islet.icon}.png`}
                      alt=""
                      className="size-6 object-contain"
                    />
                  ) : null}
                  {shortName(islet.name)}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="relative mt-2 text-fine font-bold text-night-sea-muted">{note}</p>
    </div>
  );
}

function shortName(name: string): string {
  return name.replace(/ Islet$/, "");
}

const WIDE = "(min-width: 64rem)";

function sameCreatures(islets: VoyageIslet[]): Map<string, string[]> {
  const byList = new Map<string, string[]>();
  const keyOf = (islet: VoyageIslet) => islet.creatures.map((creature) => creature.name).join("|");
  for (const islet of islets) {
    if (islet.creatures.length === 0) continue;
    const key = keyOf(islet);
    byList.set(key, [...(byList.get(key) ?? []), islet.name]);
  }
  return new Map(
    islets.map((islet) => [
      islet.name,
      (byList.get(keyOf(islet)) ?? []).filter((name) => name !== islet.name),
    ]),
  );
}

function isletSlug(islet: VoyageIslet): string {
  return islet.href?.split("/").pop() ?? islet.name;
}

export function ItemStatus({
  match,
  onShow,
  onClear,
}: {
  match: ItemMatch;
  onShow: (zone: string, islet: VoyageIslet) => void;
  onClear: () => void;
}) {
  const t = useTranslations("where");
  const format = useFormatter();
  const action = "link tap cursor-pointer font-bold";
  return (
    <p role="status" className="text-small leading-7">
      {match.islets.length === 0
        ? t("noIslet", { name: match.name })
        : t.rich(match.tree ? "itemGrows" : "itemFound", {
            name: match.name,
            b: (chunks) => <b className="font-extrabold">{chunks}</b>,
            islets: () =>
              format.list(
                match.islets.map(({ zone, islet }) => (
                  <button key={`${zone}-${islet.name}`} type="button" onClick={() => onShow(zone, islet)} className={action}>
                    {islet.name}
                  </button>
                )),
                { type: "conjunction" },
              ),
          })}
      {match.islets.length > 0 && (
        <>
          {" "}
          <button type="button" onClick={onClear} className={action}>
            {t("showAll")}
          </button>
        </>
      )}
    </p>
  );
}

const NO_ITEMS: readonly VoyageItem[] = [];

export const PICK_EVENT = "starsea:pick";

export interface PickDetail {
  zone: string;
  islet: string;
}

export function VoyageGuide({
  zones,
  encounters,
  items = NO_ITEMS,
  simple = false,
}: {
  zones: VoyageZone[];
  encounters: VoyageEncounter[];
  items?: readonly VoyageItem[];
  simple?: boolean;
}) {
  const t = useTranslations("voyage");
  const tb = useTranslations("blueprints");
  const tw = useTranslations("where");
  const [zoneId, setZoneId] = useState(zones[0].id);
  const [kind, setKind] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"chart" | "list">("chart");
  const [picked, setPicked] = useState<string | null>(null);
  const [itemSlug, setItemSlug] = useState<string | null>(null);
  const detail = useRef<HTMLDivElement>(null);
  const zone = zones.find((entry) => entry.id === zoneId) ?? zones[0];
  const kinds = useMemo(() => [...new Set(zone.islets.map((islet) => islet.kind))], [zone]);
  const shared = useMemo(() => sameCreatures(zone.islets), [zone]);
  const needle = query.trim().toLowerCase();
  const match = useMemo(() => findItem(zones, items, itemSlug), [zones, items, itemSlug]);
  const highlighted = match && match.islets.length > 0 ? match.slugs : undefined;
  const elsewhere = simple ? otherZonesWith(zones, zone.id, needle) : [];
  const shown = zone.islets.filter(
    (islet) =>
      (!kind || islet.kind === kind) &&
      (!needle || matchesQuery(islet, needle)),
  );
  const dimmed = (islet: VoyageIslet) =>
    !shown.includes(islet) || (!needle && highlighted !== undefined && !growsItem(islet, highlighted));
  const chosen = shown.find((islet) => islet.name === picked) ?? shown[0] ?? null;
  const hasMap = Boolean(VOYAGE_ART_URL && zone.map && hasMeasuredSpots(zone.id));

  function clearFilters() {
    setQuery("");
    setKind(null);
  }

  function remember(nextZone: string, islet: VoyageIslet | undefined) {
    const url = new URL(window.location.href);
    url.searchParams.set("zone", nextZone);
    if (islet) url.searchParams.set("islet", isletSlug(islet));
    else url.searchParams.delete("islet");
    window.history.replaceState(window.history.state, "", url);
  }

  useEffect(() => {
    const restore = () => {
    const params = new URLSearchParams(window.location.search);
    const wantedZone = zones.find((entry) => entry.id === params.get("zone"));
    const slug = params.get("islet");
    const wantedItem = findItem(zones, items, params.get("item"));
    const home =
      wantedZone ??
      zones.find((entry) => entry.islets.some((islet) => isletSlug(islet) === slug)) ??
      zones.find((entry) => entry.id === wantedItem?.islets[0]?.zone) ??
      zones[0];
    const found =
      home.islets.find((islet) => isletSlug(islet) === slug) ??
      wantedItem?.islets.find((entry) => entry.zone === home.id)?.islet;
    setItemSlug(wantedItem?.slug ?? null);
    setZoneId(home.id);
    setPicked(found?.name ?? null);
    };
    const frame = window.requestAnimationFrame(restore);
    return () => window.cancelAnimationFrame(frame);
  }, [zones, items]);

  useEffect(() => {
    if (!simple) return;
    const onPick = (event: Event) => {
      const { zone: wanted, islet } = (event as CustomEvent<PickDetail>).detail;
      const home = zones.find((entry) => entry.id === wanted);
      if (!home) return;
      setZoneId(home.id);
      setKind(null);
      setQuery("");
      setPicked(islet);
      remember(home.id, home.islets.find((entry) => entry.name === islet));
      const top = document.getElementById("map")?.getBoundingClientRect().top;
      if (top === undefined) return;
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollBy({ top: top - 104, behavior: still ? "auto" : "smooth" });
    };
    window.addEventListener(PICK_EVENT, onPick);
    return () => window.removeEventListener(PICK_EVENT, onPick);
  }, [simple, zones]);

  function openZone(next: string, islet?: VoyageIslet) {
    const shownFirst = islet ?? match?.islets.find((entry) => entry.zone === next)?.islet;
    setZoneId(next);
    setKind(null);
    setPicked(shownFirst?.name ?? null);
    remember(next, islet);
  }

  function showIslet(next: string, islet: VoyageIslet) {
    setQuery("");
    openZone(next, islet);
  }

  function dropItem() {
    setItemSlug(null);
    const url = new URL(window.location.href);
    url.searchParams.delete("item");
    window.history.replaceState(window.history.state, "", url);
  }

  function pick(name: string) {
    setPicked(name);
    remember(zone.id, zone.islets.find((islet) => islet.name === name));
    if (window.matchMedia(WIDE).matches) return;
    window.requestAnimationFrame(() => {
      const box = detail.current?.getBoundingClientRect();
      if (!box || box.top < window.innerHeight * 0.6) return;
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollBy({ top: box.top - window.innerHeight * 0.3, behavior: still ? "auto" : "smooth" });
    });
  }

  const viewSwitch = (className: string) => (
    <Segmented
      legend={t("viewLabel")}
      value={view}
      onChange={setView}
      options={(["chart", "list"] as const).map((entry) => ({
        value: entry,
        label: t(entry === "chart" && VOYAGE_ART_URL ? "view.map" : `view.${entry}`),
      }))}
      className={className}
    />
  );

  const noMatch = (
    <EmptyState
      mark="boat"
      role="status"
      action={
        <Button variant="secondary" size="compact" onClick={clearFilters}>
          {tb("clearFilters")}
        </Button>
      }
    >
      {t("noMatch")}
    </EmptyState>
  );

  const search = (
    <TextInput
      type="search"
      value={query}
      onChange={(event) => setQuery(event.target.value)}
      placeholder={t("filter")}
      aria-label={t("filter")}
      className="w-full sm:w-80"
    />
  );

  const zonePicker = (
    <Segmented
      legend={t("zones")}
      value={zone.id}
      onChange={(next) => openZone(next)}
      options={zones.map((entry) => ({
        value: entry.id,
        label: simple ? (
          entry.title
        ) : (
          <>
            {entry.title} <span className="tabular-nums">{entry.islets.length}</span>
          </>
        ),
      }))}
      className={simple ? "w-full" : "flex-1 sm:max-w-[40rem]"}
    />
  );

  const map =
    hasMap && zone.map ? (
      <ZoneMap
        zone={{ ...zone, map: zone.map }}
        note={t("measuredNote")}
        dimmed={dimmed}
        picked={chosen?.name ?? null}
        onPick={pick}
      />
    ) : (
      <Chart
        islets={zone.islets}
        dimmed={dimmed}
        picked={chosen?.name ?? null}
        onPick={pick}
        label={zone.title}
      />
    );

  const panel = chosen ? (
    <Islet islet={chosen} sharedWith={shared.get(chosen.name) ?? []} marked={highlighted} layout="side" />
  ) : (
    noMatch
  );

  const panelBox =
    "min-w-0 lg:sticky lg:top-[calc(var(--spacing-header)+1rem)] lg:max-h-[calc(100dvh-var(--spacing-header)-2rem)] lg:overflow-y-auto lg:overscroll-contain lg:rounded-ctl lg:bg-panel lg:p-3.5";

  return (
    <TierInfoProvider>
    <div className="flex flex-col gap-4">
      {simple ? (
        zonePicker
      ) : (
        <div className="flex items-center justify-between gap-3">
          {zonePicker}
          {viewSwitch("flex-none max-sm:hidden")}
        </div>
      )}

      {match && <ItemStatus match={match} onShow={showIslet} onClear={dropItem} />}

      {!simple && (
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
          {search}
          <ScrollFade className="-mx-3.5 min-w-0 overflow-x-auto px-3.5 [scrollbar-width:none] sm:mx-0 sm:flex-1 sm:overflow-visible sm:px-0">
            <div role="group" aria-label={t("kinds")} className="flex w-max gap-1.5 sm:w-auto sm:flex-wrap">
              <button
                type="button"
                aria-pressed={kind === null}
                onClick={() => setKind(null)}
                className={chipClasses({ pressed: kind === null, touch: true })}
              >
                {t("allKinds")}
              </button>
              {kinds.map((entry) => (
                <button
                  key={entry}
                  type="button"
                  aria-pressed={kind === entry}
                  onClick={() => setKind(kind === entry ? null : entry)}
                  className={chipClasses({ pressed: kind === entry, touch: true })}
                >
                  {entry}
                </button>
              ))}
            </div>
          </ScrollFade>
        </div>
      )}

      {!simple && viewSwitch("self-start sm:hidden")}

      {simple || view === "chart" ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
          <div className="flex min-w-0 flex-col gap-3">
            <div className="relative flex flex-col gap-2">
              <TierInfoButton onMap={simple} />
              {map}
              {!hasMap && <p className="text-fine text-muted">{t("chartNote")}</p>}
            </div>
            {simple && search}
            {simple && (
              <div role="status" className={cn("flex flex-col text-small", elsewhere.length === 0 && "sr-only")}>
                {elsewhere.map((entry) => (
                  <div key={entry.id} className="flex flex-wrap items-center gap-x-3">
                    <span>{tw("foundIn", { zone: entry.title })}</span>
                    <button
                      type="button"
                      onClick={() => openZone(entry.id)}
                      aria-label={`${tw("show")}: ${entry.title}`}
                      className="link min-h-11 min-w-11 cursor-pointer text-start font-extrabold"
                    >
                      {tw("show")}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div ref={detail} className={panelBox}>
            {panel}
          </div>
        </div>
      ) : shown.length === 0 ? (
        noMatch
      ) : (
        <div className="relative">
          <TierInfoButton />
          <ul>
          {shown.map((islet) => (
            <li
              key={islet.name}
              className="border-b border-line py-4 first:pt-0 last:border-b-0"
            >
              <Islet islet={islet} sharedWith={shared.get(islet.name) ?? []} layout="row" />
            </li>
          ))}
          </ul>
        </div>
      )}

      {encounters.length > 0 && (
        <section aria-labelledby="voyage-encounters" className="pt-2">
          <LeafHeading id="voyage-encounters" title={t("encounters")} />
          <p className="max-w-measure text-small text-muted">{t("encountersLead")}</p>
          <ul className="mt-2.5 grid gap-x-6 sm:grid-cols-2">
            {encounters.map((encounter) => (
              <li
                key={encounter.name}
                className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-line py-2"
              >
                <span className="font-display font-extrabold">{encounter.name}</span>
                <span className="text-small text-muted">{encounter.galaxy}</span>
                <span className="ml-auto inline-flex items-center gap-1.5 text-small font-bold">
                  {encounter.neighbors.map((neighbor) => (
                    <span key={neighbor.name} className="inline-flex items-center gap-1.5">
                      {neighbor.art && <IconTile entity={neighbor.art} size="xs" />}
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
    </TierInfoProvider>
  );
}
