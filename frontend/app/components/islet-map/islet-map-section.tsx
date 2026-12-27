import type { ReactNode } from "react";
import { OpenOnHash } from "@/app/components/entity/OpenOnHash";
import { EntityLink } from "@/app/components/entity/sections";
import { PageMessages } from "@/app/components/shell/PageMessages";
import { GuideImage } from "@/app/components/ui/GuideImage";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import type { Voice, Voices } from "@/i18n/voices";
import { PUZZLE_ID, needsHelp, orderedSpots, positionOf, shareOf, shownWidth, spreadShares, turnedSize } from "@/lib/islet-map";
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
import { IsletMapView, type ShownLandmark, type ShownSpot } from "./IsletMapView";
import { MarkSpotsEntry } from "./MarkSpotsEntry";
import { LandmarkBadge } from "./symbols";

type Say = Voices["say"];

const LAND_TONES = 8;
const DOT_UNITS = 0.5;
const SURFACES_LISTED: readonly MapSurface[] = ["water", "sand", "shallow", "sea"];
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
  waterfall: { stroke: "var(--map-fall)", strokeWidth: 2.6, strokeLinecap: "round", strokeDasharray: "0.1 4" },
  step: { stroke: "var(--map-cliff)", strokeWidth: 2.4 },
} as const;

function lineSwatch(line: keyof typeof LINES, ground: string) {
  return (
    <Swatch>
      <rect width="28" height="18" fill={`var(--map-${ground})`} />
      <path d="M0 9H28" fill="none" {...LINES[line]} />
    </Swatch>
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

function Legend({ map, crops, say, locale }: {
  map: IsletMap;
  crops: readonly Entity[];
  say: Say;
  locale: Locale;
}) {
  const word = (key: string) => {
    const voice = say(`isletMap.${key}`);
    return { text: voice.t(`isletMap.${key}` as "isletMap.legend.title"), lang: voice.locale === locale ? undefined : HTML_LANG[voice.locale] };
  };
  const entries: { key: string; mark: ReactNode; text: string; lang?: string; count?: number }[] = [];
  if (map.levels > 1) {
    entries.push({ key: "ground", mark: ramp(map.levels), ...word("legend.ground") });
    entries.push({ key: "step", mark: lineSwatch("step", "land-1"), ...word("legend.step") });
  }
  for (const floor of MAP_FLOORS) {
    if (map.floors.includes(floor)) entries.push({ key: floor, mark: flat(floor), ...word(`legend.${floor}`) });
  }
  for (const surface of SURFACES_LISTED) {
    if (map.surfaces.includes(surface)) entries.push({ key: surface, mark: flat(surface), ...word(`legend.${surface}`) });
  }
  for (const feature of MAP_FEATURES) {
    if (!map.features.includes(feature)) continue;
    const mark = feature === "waterfall" ? lineSwatch("waterfall", "water") : flat("rim");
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
  const position = positionOf(map, degrees, spot);
  const place = say(`isletMap.position.${position}`);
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
    sure: spot.sure,
    spoiler: spot.spoiler === true,
    at: shareOf(map, degrees, spot),
    label,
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
          {note ? (
            <p className="text-small [overflow-wrap:anywhere]" lang={inEnglish(spot.note ?? {}, locale) ? "en" : undefined}>
              {note}
            </p>
          ) : (
            <p className="text-small" lang={english(place.locale)}>
              {place.t(`isletMap.position.${position}`)}
            </p>
          )}
          {facts.length > 0 && <p className="text-fine text-muted">{facts.join(" · ")}</p>}
        </div>
        {picture && (
          <div className="prose-wiki w-2/5 flex-none @2xl:w-40">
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
  const spots = orderedSpots(map, degrees, entity.spots ?? []).map((spot) =>
    shownSpot(spot, map, degrees, neighbor, say, locale),
  );
  const open = spots.filter((spot) => !needsHelp(spot));
  const inHelp = spots.filter(needsHelp);
  const badges = map.landmarks.filter((landmark) => landmark.type !== "crop");
  const shares = spreadShares(map, degrees, badges);
  const landmarks = badges.map((badge, at): ShownLandmark => ({
    type: badge.type as ShownLandmark["type"],
    at: shares[at],
  }));
  const plain = (key: string, values?: Record<string, string>) =>
    say(`isletMap.${key}`).t(`isletMap.${key}` as "isletMap.title", values as { name: string });
  const named = (key: "title" | "alt") => {
    const voice = say(`isletMap.${key}`);
    return voice.t(`isletMap.${key}`, { name: name(voice.locale) });
  };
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
          art={{ light: `${CDN_URL}/${map.art.light}`, dark: `${CDN_URL}/${map.art.dark}` }}
          words={{
            alt: named("alt"),
            spots: plain("spots"),
            failed: plain("failed"),
            show: plain("showHelp"),
            hide: plain("hideHelp"),
            revealed: plain(inHelp.some(({ spoiler }) => spoiler) ? "helpShownMore" : "helpShown"),
          }}
          landmarks={landmarks}
          dots={{
            size: (DOT_UNITS * map.pixelsPerUnit) / turnedSize(map, degrees).w,
            at: map.landmarks.filter(({ type }) => type === "crop").map((place) => shareOf(map, degrees, place)),
          }}
          spots={open}
          helpSpots={inHelp}
          steps={steps}
          below={
            <>
              {!confirmed && <p className="mt-2 max-w-measure text-fine text-muted">{plain("mayBeTurned")}</p>}
              <PageMessages names={["isletMap"]}>
                <MarkSpotsEntry islet={entity.id} />
              </PageMessages>
            </>
          }
          legend={<Legend map={map} crops={crops} say={say} locale={locale} />}
        />
        {(steps || inHelp.length > 0) && <OpenOnHash />}
      </>
    ),
  };
}
