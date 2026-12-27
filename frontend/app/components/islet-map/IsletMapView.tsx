"use client";

import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { Segmented } from "@/app/components/ui/Segmented";
import { cn } from "@/lib/cn";
import { PUZZLE_ID, spotTargets, turnedSize, type Share } from "@/lib/islet-map";
import { layoutPins, type Mark, type PinLayout } from "@/lib/islet-pins";
import { badgeRise, spotRise, type TiltedPlace } from "@/lib/islet-tilt";
import { clipPath, type Point } from "@/lib/voyage-hit";
import type { IsletMap, LandmarkType, SpotType } from "@/types/game-data";
import { MapArt } from "./MapArt";
import { LandmarkBadge, SpotSymbol, Stalk } from "./symbols";
import { useHelpOpen } from "./use-help-open";

export type MapView = "tilted" | "flat";

export interface ShownSpot {
  id: string;
  type: SpotType;
  icon?: string;
  sure: boolean;
  spoiler: boolean;
  at: Share;
  label: string;
  row: ReactNode;
  tilted?: TiltedPlace & { label: string };
}

export interface ShownLandmark {
  type: Exclude<LandmarkType, "crop">;
  at: Share;
  tilted?: TiltedPlace;
}

export interface MapDots {
  size: number;
  at: Share[];
}

export interface TiltedView {
  size: IsletMap["size"];
  width: number;
  headRoom: number;
  art: IsletMap["art"];
  art2x: IsletMap["art"];
  dots: MapDots;
  words: Record<"title" | MapView | "behind", SpokenWord> & { alt: string };
}

export interface SpokenWord {
  text: string;
  lang?: string;
}

export interface MapWords {
  alt: string;
  spots: string;
  failed: string;
  show: string;
  hide: string;
  revealed: string;
}

const DOT_RINGS = 2;

const badgeId = (index: number) => `landmark-${index}`;
const percent = (share: number) => `${(share * 100).toFixed(2)}%`;
const anchor = (id: string) => `spot-${id}`;

function pinnedHeight(): number {
  return (
    document.querySelector("[data-jump-bar]")?.getBoundingClientRect().bottom ??
    document.querySelector("header")?.getBoundingClientRect().bottom ??
    0
  );
}

function bringIntoView(row: HTMLElement) {
  const { top, bottom } = row.getBoundingClientRect();
  if (top >= pinnedHeight() && bottom <= window.innerHeight) return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  row.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
}

function Spoken({ word: { text, lang } }: { word: SpokenWord }) {
  return lang ? <span lang={lang}>{text}</span> : text;
}

export function IsletMapView({
  size: flatSize,
  degrees,
  width: flatWidth,
  art,
  words,
  landmarks,
  dots: flatDots,
  tilted,
  spots,
  helpSpots,
  steps,
  caption,
  below,
  legend,
}: {
  size: IsletMap["size"];
  degrees: number;
  width: number;
  art: IsletMap["art"];
  words: MapWords;
  landmarks: readonly ShownLandmark[];
  dots: MapDots;
  tilted?: TiltedView;
  spots: readonly ShownSpot[];
  helpSpots: readonly ShownSpot[];
  steps: ReactNode;
  caption: ReactNode;
  below: ReactNode;
  legend: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const help = useRef<HTMLDetailsElement>(null);
  const [view, setView] = useState<MapView>("tilted");
  const angled = view === "tilted" ? tilted : undefined;
  const width = angled?.width ?? flatWidth;
  const dots = angled?.dots ?? flatDots;
  const [drawn, setDrawn] = useState(width);
  const [failed, setFailed] = useState<MapView | null>(null);
  const [loaded, setLoaded] = useState<Partial<Record<MapView, boolean>>>({});
  const revealed = useHelpOpen(help);
  const [selected, setSelected] = useState<string | null>(null);
  const fail = useCallback(() => setFailed(view), [view]);
  const load = useCallback(() => setLoaded((views) => (views[view] ? views : { ...views, [view]: true })), [view]);
  const turned = angled?.size ?? turnedSize({ size: flatSize }, degrees);
  const ratio = turned.w / turned.h;

  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const read = () => setDrawn(element.getBoundingClientRect().width || width);
    read();
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => observer.disconnect();
  }, [width]);

  const height = drawn / ratio;
  const shown = revealed ? [...spots, ...helpSpots] : spots;
  const footOf = (spot: ShownSpot) => (angled && spot.tilted ? spot.tilted.at : spot.at);
  const badges = landmarks.map(({ type, at, tilted: place }, index) => ({
    id: badgeId(index),
    type,
    foot: angled && place ? place.at : at,
    behind: Boolean(angled && place?.behind),
  }));
  const { closed, opened } = useMemo(() => {
    const markOf = (kind: Mark["kind"], id: string, { at, tilted: place }: { at: Share; tilted?: TiltedPlace }): Mark =>
      angled && place
        ? { id, kind, foot: place.at, rise: kind === "pin" ? spotRise(place) : badgeRise(place) }
        : { id, kind, foot: at, rise: 0 };
    const pinOf = (spot: ShownSpot) => markOf("pin", spot.id, spot);
    const first = [...spots.map(pinOf), ...landmarks.map((landmark, index) => markOf("badge", badgeId(index), landmark))];
    const space = {
      width: drawn,
      height,
      headRoom: angled?.headRoom ?? 0,
      numbered: spots.length + helpSpots.length > 1,
      dots: { size: dots.size * drawn + DOT_RINGS, at: dots.at },
    };
    const closed = layoutPins(first, space);
    let whole: PinLayout | undefined;
    const opened = () => (whole ??= layoutPins([...first, ...helpSpots.map(pinOf)], space, closed));
    return { closed, opened };
  }, [angled, dots, drawn, height, helpSpots, landmarks, spots]);
  const { heads, stalks } = revealed && helpSpots.length > 0 ? opened() : closed;
  const headFrom = ({ id }: { id: string }) => heads.get(id) as Point;
  const spotIds = new Set(shown.map(({ id }) => id));
  const behindIds = new Set([
    ...badges.filter(({ behind }) => behind).map(({ id }) => id),
    ...shown.filter((spot) => angled && spot.tilted?.behind).map(({ id }) => id),
  ]);
  const pinned = shown.map((spot) => ({
    id: spot.id,
    at: { left: footOf(spot).left + headFrom(spot).x / drawn, top: footOf(spot).top + headFrom(spot).y / height },
  }));
  const someBehind = angled && [...shown, ...landmarks].some((mark) => mark.tilted?.behind);
  const numbered = shown.length > 1;
  const targets = spotTargets(pinned, drawn, height);

  function toggle(event: MouseEvent, id: string) {
    event.preventDefault();
    const next = selected === id ? null : id;
    setSelected(next);
    const row = next ? document.getElementById(anchor(next)) : null;
    if (!row) return;
    row.focus({ preventScroll: true });
    bringIntoView(row);
  }

  function release(event: KeyboardEvent) {
    if (event.key !== "Escape" || selected === null) return;
    const spot = box.current?.querySelector<HTMLElement>(`a[href="#${CSS.escape(anchor(selected))}"]`);
    setSelected(null);
    spot?.focus({ preventScroll: true });
  }

  const rows = (list: readonly ShownSpot[], from: number, className?: string) => (
    <ul className={cn("flex flex-col gap-1", className)}>
      {list.map((spot, at) => (
        <li
          key={spot.id}
          id={anchor(spot.id)}
          tabIndex={-1}
          className={cn(
            "-mx-2 grid scroll-mt-32 grid-cols-[2.75rem_minmax(0,1fr)] items-start gap-x-2.5 rounded-ctl px-2 py-1.5",
            selected === spot.id && "bg-raise",
          )}
        >
          <SpotSymbol
            type={spot.type}
            icon={spot.icon}
            sure={spot.sure}
            selected={selected === spot.id}
            number={numbered ? from + at + 1 : null}
          />
          {spot.row}
        </li>
      ))}
    </ul>
  );

  return (
    <div className="@container" data-map-view={angled ? "tilted" : "flat"} onKeyDown={release}>
      <div className="grid gap-x-6 gap-y-4 @2xl:grid-cols-[25rem_minmax(0,1fr)]">
        <div className="min-w-0">
          {tilted && (
            <Segmented<MapView>
              legend={<Spoken word={tilted.words.title} />}
              options={[
                { value: "tilted", label: <Spoken word={tilted.words.tilted} /> },
                { value: "flat", label: <Spoken word={tilted.words.flat} /> },
              ]}
              value={view}
              onChange={setView}
              className="mb-3 w-fit max-w-full"
            />
          )}
          <div
            ref={box}
            role="group"
            aria-label={words.spots}
            data-islet-map
            style={{ width, aspectRatio: ratio, marginTop: angled?.headRoom }}
            className="relative max-w-full"
          >
            {failed === view ? (
              <p role="status" className="max-w-measure py-2 font-bold">
                {words.failed}
              </p>
            ) : (
              <>
                {angled ? (
                  <MapArt
                    key="tilted"
                    size={angled.size}
                    art={angled.art}
                    art2x={angled.art2x}
                    alt={angled.words.alt}
                    onLoad={load}
                    onFail={fail}
                  />
                ) : (
                  <MapArt
                    key="flat"
                    size={flatSize}
                    art={art}
                    degrees={degrees}
                    alt={words.alt}
                    onLoad={load}
                    onFail={fail}
                  />
                )}
                <div className={cn("absolute inset-0", !loaded[view] && "invisible")}>
                  {dots.at.map((at) => (
                    <span
                      key={`${at.left}-${at.top}`}
                      aria-hidden
                      data-landmark="crop"
                      style={{ left: percent(at.left), top: percent(at.top), width: percent(dots.size) }}
                      className="absolute aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink ring-1 ring-paper"
                    />
                  ))}
                  {stalks.map(({ ids, foot, lines }) => {
                    const behind = ids.some((id) => behindIds.has(id));
                    return (
                      <span
                        key={ids[0]}
                        aria-hidden
                        data-stalk={behind ? "behind" : "seen"}
                        style={{ left: percent(foot.left), top: percent(foot.top) }}
                        className="pointer-events-none absolute"
                      >
                        <Stalk lines={lines} behind={behind} spot={spotIds.has(ids[0])} />
                      </span>
                    );
                  })}
                  {badges.map(({ id, type, foot }) => (
                    <span
                      key={id}
                      aria-hidden
                      data-landmark={type}
                      style={{
                        left: percent(foot.left),
                        top: percent(foot.top),
                        marginLeft: headFrom({ id }).x,
                        marginTop: headFrom({ id }).y,
                      }}
                      className="absolute -translate-x-1/2 -translate-y-1/2"
                    >
                      <LandmarkBadge type={type} />
                    </span>
                  ))}
                  {shown.map((spot, at) => {
                    const area = targets.get(spot.id);
                    if (!area) return null;
                    const { rect, center } = area;
                    const foot = footOf(spot);
                    const head = headFrom(spot);
                    const label = (angled && spot.tilted?.label) || spot.label;
                    return (
                      <a
                        key={spot.id}
                        href={`#${anchor(spot.id)}`}
                        aria-label={numbered ? `${at + 1}. ${label}` : label}
                        aria-current={selected === spot.id ? "true" : undefined}
                        data-spot={spot.id}
                        onClick={(event) => toggle(event, spot.id)}
                        style={{ left: percent(foot.left), top: percent(foot.top), marginLeft: head.x, marginTop: head.y }}
                        className="group/spot absolute block size-0 outline-none"
                      >
                        <SpotSymbol
                          type={spot.type}
                          icon={spot.icon}
                          sure={spot.sure}
                          selected={selected === spot.id}
                          number={numbered ? at + 1 : null}
                          className="pointer-events-none absolute -top-[22px] -left-[22px] rounded-ctl group-focus-visible/spot:outline-[3px] group-focus-visible/spot:outline-focus"
                        />
                        <span
                          data-target
                          style={{
                            left: rect.left - center.x,
                            top: rect.top - center.y,
                            width: rect.right - rect.left,
                            height: rect.bottom - rect.top,
                            clipPath: clipPath(area),
                          }}
                          className="absolute block cursor-pointer touch-manipulation"
                        />
                      </a>
                    );
                  })}
                </div>
              </>
            )}
          </div>
          {failed !== view && (
            <>
              {someBehind && (
                <p className="mt-2 max-w-measure text-fine text-muted">
                  <Spoken word={angled.words.behind} />
                </p>
              )}
              {caption}
            </>
          )}
          {below}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          {spots.length > 0 && rows(spots, 0)}
          {(steps || helpSpots.length > 0) && (
            <details ref={help} id={PUZZLE_ID} className="group/help scroll-mt-32">
              <summary className="link inline-flex min-h-11 cursor-pointer items-center font-extrabold">
                <span className="group-open/help:hidden">{words.show}</span>
                <span className="hidden group-open/help:inline">{words.hide}</span>
              </summary>
              <div className="flex flex-col gap-3 pt-1">
                {steps}
                {helpSpots.length > 0 && rows(helpSpots, spots.length)}
              </div>
            </details>
          )}
          {helpSpots.length > 0 && (
            <p role="status" className="sr-only">
              {revealed ? words.revealed : ""}
            </p>
          )}
          {legend}
        </div>
      </div>
    </div>
  );
}
