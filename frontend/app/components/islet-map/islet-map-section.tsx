import type { ReactNode } from "react";
import { OpenOnHash } from "@/app/components/entity/OpenOnHash";
import { EntityLink } from "@/app/components/entity/sections";
import { PageMessages } from "@/app/components/shell/PageMessages";
import { GuideImage } from "@/app/components/ui/GuideImage";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { cn } from "@/lib/cn";
import type { Voice, Voices } from "@/i18n/voices";
import { PUZZLE_ID, needsHelp, orderedSpots, placeAmong, shareOf, shownWidth, turnedSize, type Share } from "@/lib/islet-map";
import { headRoom, tiltedPlaces, tiltedWidth, type TiltedPlace } from "@/lib/islet-tilt";
import { splitSections, type MarkdownSection } from "@/lib/markdown";
import { inEnglish, localize } from "@/lib/localize";
import { CDN_URL } from "@/lib/site";
import {
  LANDMARK_TYPES,
  MAP_FEATURES,
  MAP_FLOORS,
  type Entity,
  type Islet,
  type IsletMap,
  type IsletSpot,
  type LandmarkType,
  type Localized,
  type MapSurface,
  type Neighbor,
} from "@/types/game-data";
import { IsletMapView, type MapView, type ShownLandmark, type ShownSpot, type SpokenWord, type TiltedView } from "./IsletMapView";
import { MarkSpotsEntry } from "./MarkSpotsEntry";
import { LandmarkBadge } from "./symbols";

type Say = Voices["say"];

const LAND_TONES = 8;
const DOT_UNITS = 0.5;
const SURFACES_LISTED: readonly MapSurface[] = ["water", "sand", "shallow", "sea"];
const ONLY_IN: Record<MapView, string> = {
  tilted: "[[data-map-view=flat]_&]:hidden",
  flat: "[[data-map-view=tilted]_&]:hidden",
};
const PICTURE_ROOT = `${CDN_URL}/`;

export interface MapSection {
  title: string;
  jump: string;
  hasAnswers: boolean;
  body: ReactNode;
}

export function puzzleSteps(notes: Localized, locale: Locale): MarkdownSection | null {
  const at = splitSections(notes.eng ?? "").sections.findIndex((section) => section.id === PUZZLE_ID);
  return at < 0 ? null : (splitSections(localize(notes, locale)).sections[at] ?? null);
}

function Swatch({ children }: { children: ReactNode }) {
  return (
    <svg aria-hidden viewBox="0 0 28 18" className="h-[18px] w-7 flex-none overflow-hidden rounded-[4px]">
      {children}
    </svg>
  );
}

const flat = (color: string) => (
  <Swatch>
    <rect width="28" height="18" fill={`var(--map-${color})`} />
  </Swatch>
);

const LINES = {
  waterfall: { d: "M0 9H28", stroke: "var(--map-fall)", strokeWidth: 2.6, strokeLinecap: "round", strokeDasharray: "0.1 4" },
  step: { d: "M0 9H28", stroke: "var(--map-cliff)", strokeWidth: 2.4 },
  wall: { d: "M0 10H28", stroke: "var(--map-wall)", strokeWidth: 9 },
  stripes: { d: "M3.5 0V18M10.5 0V18M17.5 0V18M24.5 0V18", stroke: "var(--map-fall)", strokeWidth: 3.5, strokeOpacity: 0.55 },
} as const;

function lineSwatch(line: keyof typeof LINES, ground: string) {
  return (
    <Swatch>
      <rect width="28" height="18" fill={`var(--map-${ground})`} />
      <path fill="none" {...LINES[line]} />
    </Swatch>
  );
}

function byView(map: IsletMap, flatMark: ReactNode, tiltedMark: ReactNode) {
  if (!map.tilted) return flatMark;
  return (
    <>
      <span className={ONLY_IN.flat}>{flatMark}</span>
      <span className={ONLY_IN.tilted}>{tiltedMark}</span>
    </>
  );
}

function ramp(levels: number) {
  const tones = Math.min(LAND_TONES, levels);
  return (
    <Swatch>
      {Array.from({ length: tones }, (_, at) => (
        <rect
          key={at}
          x={(28 / tones) * at}
          width={28 / tones + 0.5}
          height="18"
          fill={`var(--map-land-${at})`}
        />
      ))}
    </Swatch>
  );
}

function spokenWord(key: string, say: Say, locale: Locale): SpokenWord {
  const voice = say(`isletMap.${key}`);
  return {
    text: voice.t(`isletMap.${key}` as "isletMap.legend.title"),
    lang: voice.locale === locale ? undefined : HTML_LANG[voice.locale],
  };
}

function Legend({ map, crops, say, locale }: {
  map: IsletMap;
  crops: readonly Entity[];
  say: Say;
  locale: Locale;
}) {
  const word = (key: string) => spokenWord(key, say, locale);
  const entries: { key: string; mark: ReactNode; text: string; lang?: string; count?: number }[] = [];
  if (map.levels === 1) entries.push({ key: "ground", mark: flat("land-0"), ...word("legend.land") });
  if (map.levels > 1) {
    entries.push({ key: "ground", mark: ramp(map.levels), ...word("legend.ground") });
    entries.push({ key: "step", mark: byView(map, lineSwatch("step", "land-1"), lineSwatch("wall", "land-1")), ...word("legend.step") });
  }
  for (const floor of MAP_FLOORS) {
    if (map.floors.includes(floor)) entries.push({ key: floor, mark: flat(floor), ...word(`legend.${floor}`) });
  }
  for (const surface of SURFACES_LISTED) {
    if (map.surfaces.includes(surface)) entries.push({ key: surface, mark: flat(surface), ...word(`legend.${surface}`) });
  }
  for (const feature of MAP_FEATURES) {
    if (!map.features.includes(feature)) continue;
    const mark =
      feature === "waterfall"
        ? byView(map, lineSwatch("waterfall", "water"), lineSwatch("stripes", "water"))
        : flat("rim");
    entries.push({ key: feature, mark, ...word(`legend.${feature}`) });
  }
  const amount = (type: LandmarkType, id?: string) =>
    map.landmarks.filter((landmark) => landmark.type === type && landmark.entity?.id === id).length;
  for (const type of LANDMARK_TYPES) {
    const count = amount(type);
    if (type === "crop" || count === 0) continue;
    entries.push({ key: type, mark: <LandmarkBadge type={type} />, ...word(`landmark.${type}`), count });
  }
  for (const crop of crops) {
    entries.push({
      key: crop.id,
      mark: <span aria-hidden className="mx-[5px] size-2 flex-none rounded-full bg-ink" />,
      text: localize(crop.name, locale),
      count: amount("crop", crop.id),
    });
  }
  if (entries.length === 0) return null;
  const title = word("legend.title");
  return (
    <div>
      <h3 className="mb-2" lang={title.lang}>{title.text}</h3>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-fine">
        {entries.map((entry) => (
          <li key={entry.key} className="flex min-w-0 items-start gap-2">
            <span className="flex w-7 flex-none justify-center pt-px">{entry.mark}</span>
            <span lang={entry.lang} className="min-w-0 hyphens-auto [overflow-wrap:anywhere]">
              {entry.text}
              {entry.count !== undefined && entry.count > 1 && (
                <span className="whitespace-nowrap tabular-nums"> ×{entry.count}</span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function spotName(type: IsletSpot["type"], neighbor: Neighbor | null, say: Say): { voice: Voice; key: string } {
  const key = type !== "neighbor" ? `isletMap.spot.${type}` : neighbor ? "isletMap.spot.neighbor" : "isletMap.spot.neighborPlain";
  return { voice: say(key), key };
}

function shownSpot(
  spot: IsletSpot,
  map: IsletMap,
  degrees: number,
  tilted: TiltedPlace | undefined,
  alike: Record<MapView, readonly Share[]> | null,
  neighbor: Neighbor | null,
  say: Say,
  locale: Locale,
): ShownSpot {
  const { voice, key } = spotName(spot.type, neighbor, say);
  const met = neighbor ? localize(neighbor.name, voice.locale) : "";
  const plain = voice.t.markup(key as "isletMap.spot.neighbor", { neighbor: () => met });
  const unsure = say("isletMap.unsure");
  const label = spot.sure ? plain : unsure.t("isletMap.unsure", { spot: plain });
  const note = localize(spot.note, locale).trim();
  const at = shareOf(map, degrees, spot);
  const flatPlace = alike && placeAmong(at, alike.flat);
  const tiltedPlace = alike && tilted && placeAmong(tilted.at, alike.tilted);
  const places = !flatPlace
    ? []
    : !tiltedPlace || (tiltedPlace.position === flatPlace.position && tiltedPlace.nudge === flatPlace.nudge)
      ? [{ ...flatPlace, className: undefined }]
      : [
          { ...tiltedPlace, className: ONLY_IN.tilted },
          { ...flatPlace, className: ONLY_IN.flat },
        ];
  const behind = say("isletMap.behindSpot");
  const [tier, seen, open] = [say("voyage.tier"), say("isletMap.seenOn"), say("isletMap.notConfirmed")];
  const facts = [
    spot.tiers?.length ? tier.list(spot.tiers.map((n) => tier.t("voyage.tier", { n }))) : "",
    spot.seenOn
      ? seen.t("isletMap.seenOn", {
          date: seen.format.dateTime(new Date(`${spot.seenOn}T00:00:00Z`), { dateStyle: "long", timeZone: "UTC" }),
        })
      : "",
    spot.sure ? "" : open.t("isletMap.notConfirmed"),
  ].filter(Boolean);
  const picture = spot.picture ? `${PICTURE_ROOT}${spot.picture}` : null;
  const english = (theirs: Locale) => (theirs === locale ? undefined : HTML_LANG[theirs]);
  return {
    id: spot.id,
    type: spot.type,
    icon: spot.type === "neighbor" ? neighbor?.icon : undefined,
    sure: spot.sure,
    spoiler: spot.spoiler === true,
    at,
    label,
    tilted: tilted && {
      ...tilted,
      label: tilted.behind ? behind.t("isletMap.behindSpot", { spot: label }) : label,
    },
    row: (
      <div className="flex min-w-0 items-start gap-3 pt-2">
        <div className="min-w-0 flex-1">
          <p className="font-extrabold" lang={english(voice.locale)}>
            {neighbor && spot.type === "neighbor"
              ? voice.t.rich("isletMap.spot.neighbor", {
                  neighbor: () => <EntityLink entity={neighbor} spoken={voice.locale} />,
                })
              : plain}
          </p>
          {note && (
            <p className="text-small [overflow-wrap:anywhere]" lang={inEnglish(spot.note ?? {}, locale) ? "en" : undefined}>
              {note}
            </p>
          )}
          {places.map(({ position, nudge, className }) => {
            const place = say(`isletMap.position.${position}`);
            const closer = nudge && spokenWord(`nudge.${nudge}`, say, locale);
            return (
              <p key={`${position}-${nudge}`} className={cn("text-small", className)} lang={english(place.locale)}>
                {place.t(`isletMap.position.${position}`)}
                {closer && <span lang={closer.lang}>, {closer.text}</span>}
              </p>
            );
          })}
          {facts.length > 0 && <p className="text-fine text-muted">{facts.join(" · ")}</p>}
        </div>
        {picture && (
          <div className="prose-wiki w-2/5 flex-none empty:hidden @2xl:w-40">
            <GuideImage src={picture} alt={plain} />
          </div>
        )}
      </div>
    ),
  };
}

export function isletMapSection({
  entity,
  name,
  neighbor,
  crops,
  steps,
  say,
  locale,
}: {
  entity: Islet;
  name: (locale: Locale) => string;
  neighbor: Neighbor | null;
  crops: readonly Entity[];
  steps: ReactNode;
  say: Say;
  locale: Locale;
}): MapSection | null {
  const { map } = entity;
  if (!map) return null;
  const { degrees, confirmed } = entity.mapUp?.value ?? { degrees: 0, confirmed: false };
  const placeTilted = map.tilted && tiltedPlaces(map.tilted);
  const shareInFirstView = placeTilted && ((spot: IsletSpot) => placeTilted(spot).at);
  const sameWords = (one: IsletSpot, two: IsletSpot) =>
    one.type === two.type && localize(one.note, locale).trim() === localize(two.note, locale).trim();
  const alikeWith = (spot: IsletSpot) => {
    const alike = (entity.spots ?? []).filter((other) => sameWords(spot, other));
    if (alike.length === 1 && localize(spot.note, locale).trim()) return null;
    return {
      flat: alike.map((other) => shareOf(map, degrees, other)),
      tilted: placeTilted ? alike.map((other) => placeTilted(other).at) : [],
    };
  };
  const spots = orderedSpots(map, degrees, entity.spots ?? [], shareInFirstView).map((spot) =>
    shownSpot(spot, map, degrees, placeTilted?.(spot), alikeWith(spot), neighbor, say, locale),
  );
  const open = spots.filter((spot) => !needsHelp(spot));
  const inHelp = spots.filter(needsHelp);
  const helpHasStars = inHelp.some(({ type }) => type === "star");
  const badges = map.landmarks.filter((landmark) => landmark.type !== "crop");
  const landmarks = badges.map((badge): ShownLandmark => ({
    type: badge.type as ShownLandmark["type"],
    at: shareOf(map, degrees, badge),
    tilted: placeTilted?.(badge),
  }));
  const crop = map.landmarks.filter(({ type }) => type === "crop");
  const plain = (key: string, values?: Record<string, string>) =>
    say(`isletMap.${key}`).t(`isletMap.${key}` as "isletMap.title", values as { name: string });
  const named = (key: "title" | "alt" | "altTilted") => {
    const voice = say(`isletMap.${key}`);
    return voice.t(`isletMap.${key}`, { name: name(voice.locale) });
  };
  const onCdn = ({ light, dark }: IsletMap["art"]) => ({ light: `${CDN_URL}/${light}`, dark: `${CDN_URL}/${dark}` });
  const tilted: TiltedView | undefined = map.tilted &&
    placeTilted && {
      size: map.tilted.size,
      width: tiltedWidth(map.tilted),
      headRoom: headRoom(map.tilted, spots.flatMap((spot) => spot.tilted ?? []), badges.map(placeTilted)),
      art: onCdn(map.tilted.art),
      art2x: onCdn(map.tilted.art2x),
      dots: {
        size: DOT_UNITS * Math.hypot(map.tilted.left.x, map.tilted.left.z),
        at: crop.map((place) => placeTilted(place).at),
      },
      words: {
        alt: named("altTilted"),
        title: spokenWord("view.title", say, locale),
        tilted: spokenWord("view.tilted", say, locale),
        flat: spokenWord("view.flat", say, locale),
        behind: spokenWord("behind", say, locale),
      },
    };
  const flatIsRight = confirmed && degrees !== 0;
  const mayBeTurned = spokenWord("mayBeTurned", say, locale);
  return {
    title: named("title"),
    jump: plain("jump"),
    hasAnswers: Boolean(steps) || inHelp.length > 0 || open.some(({ type }) => type === "star" || type === "chest"),
    body: (
      <>
        <IsletMapView
          size={map.size}
          degrees={degrees}
          width={shownWidth(map, degrees)}
          art={onCdn(map.art)}
          words={{
            alt: named("alt"),
            spots: plain("spots"),
            failed: plain("failed"),
            show: plain(helpHasStars ? "showHelpStars" : "showHelp"),
            hide: plain(helpHasStars ? "hideHelpStars" : "hideHelp"),
            revealed: plain(inHelp.some(({ spoiler }) => spoiler) ? "helpShownMore" : "helpShown"),
          }}
          landmarks={landmarks}
          dots={{
            size: (DOT_UNITS * map.pixelsPerUnit) / turnedSize(map, degrees).w,
            at: crop.map((place) => shareOf(map, degrees, place)),
          }}
          tilted={tilted}
          spots={open}
          helpSpots={inHelp}
          steps={steps}
          caption={
            (!confirmed || (tilted && flatIsRight)) && (
              <p
                lang={mayBeTurned.lang}
                className={cn("mt-2 max-w-measure text-fine text-muted", flatIsRight && ONLY_IN.tilted)}
              >
                {mayBeTurned.text}
              </p>
            )
          }
          below={
            <PageMessages names={["isletMap"]}>
              <MarkSpotsEntry islet={entity.id} />
            </PageMessages>
          }
          legend={<Legend map={map} crops={crops} say={say} locale={locale} />}
        />
        {(steps || inHelp.length > 0) && <OpenOnHash />}
      </>
    ),
  };
}
