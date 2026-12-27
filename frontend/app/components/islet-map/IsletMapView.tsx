"use client";

import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { cn } from "@/lib/cn";
import { PUZZLE_ID, spotTargets, turnedSize, type Share } from "@/lib/islet-map";
import { clipPath } from "@/lib/voyage-hit";
import type { IsletMap, LandmarkType, SpotType } from "@/types/game-data";
import { MapArt } from "./MapArt";
import { LandmarkBadge, SpotSymbol } from "./symbols";

export interface ShownSpot {
  id: string;
  type: SpotType;
  sure: boolean;
  at: Share;
  label: string;
  row: ReactNode;
}

export interface ShownLandmark {
  type: Exclude<LandmarkType, "crop">;
  at: Share;
}

export interface MapDots {
  size: number;
  at: Share[];
}

export interface MapWords {
  alt: string;
  spots: string;
  failed: string;
  show: string;
  hide: string;
  revealed: string;
}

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

export function IsletMapView({
  size,
  degrees,
  width,
  art,
  words,
  landmarks,
  dots,
  spots,
  puzzleSpots,
  steps,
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
  spots: readonly ShownSpot[];
  puzzleSpots: readonly ShownSpot[];
  steps: ReactNode;
  below: ReactNode;
  legend: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const help = useRef<HTMLDetailsElement>(null);
  const [drawn, setDrawn] = useState(width);
  const [failed, setFailed] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const fail = useCallback(() => setFailed(true), []);
  const turned = turnedSize({ size }, degrees);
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

  useLayoutEffect(() => {
    const element = help.current;
    if (!element) return;
    const read = () => setRevealed(element.open);
    read();
    element.addEventListener("toggle", read);
    return () => element.removeEventListener("toggle", read);
  }, []);

  const shown = revealed ? [...spots, ...puzzleSpots] : spots;
  const numbered = shown.length > 1;
  const targets = spotTargets(shown, drawn, drawn / ratio);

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
    <div className="@container" onKeyDown={release}>
      <div className="grid gap-x-6 gap-y-4 @2xl:grid-cols-[25rem_minmax(0,1fr)]">
        <div className="min-w-0">
          <div
            ref={box}
            role="group"
            aria-label={words.spots}
            data-islet-map
            style={{ width, aspectRatio: ratio }}
            className="relative max-w-full"
          >
            {failed ? (
              <p role="status" className="max-w-measure py-2 font-bold">
                {words.failed}
              </p>
            ) : (
              <>
                <MapArt size={size} art={art} degrees={degrees} alt={words.alt} onFail={fail} />
                {dots.at.map((at) => (
                  <span
                    key={`${at.left}-${at.top}`}
                    aria-hidden
                    data-landmark="crop"
                    style={{ left: percent(at.left), top: percent(at.top), width: percent(dots.size) }}
                    className="absolute aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink ring-1 ring-paper"
                  />
                ))}
                {landmarks.map(({ type, at }) => (
                  <span
                    key={`${type}-${at.left}-${at.top}`}
                    aria-hidden
                    data-landmark={type}
                    style={{ left: percent(at.left), top: percent(at.top) }}
                    className="absolute -translate-x-1/2 -translate-y-1/2"
                  >
                    <LandmarkBadge type={type} />
                  </span>
                ))}
                {shown.map((spot, at) => {
                  const area = targets.get(spot.id);
                  if (!area) return null;
                  const { rect, center } = area;
                  return (
                    <a
                      key={spot.id}
                      href={`#${anchor(spot.id)}`}
                      aria-label={numbered ? `${at + 1}. ${spot.label}` : spot.label}
                      aria-current={selected === spot.id ? "true" : undefined}
                      data-spot={spot.id}
                      onClick={(event) => toggle(event, spot.id)}
                      style={{ left: percent(spot.at.left), top: percent(spot.at.top) }}
                      className="group/spot absolute block size-0 outline-none"
                    >
                      <SpotSymbol
                        type={spot.type}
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
              </>
            )}
          </div>
          {below}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          {spots.length > 0 && rows(spots, 0)}
          {(steps || puzzleSpots.length > 0) && (
            <details ref={help} id={PUZZLE_ID} className="group/help scroll-mt-32">
              <summary className="link inline-flex min-h-11 cursor-pointer items-center font-extrabold">
                <span className="group-open/help:hidden">{words.show}</span>
                <span className="hidden group-open/help:inline">{words.hide}</span>
              </summary>
              <div className="flex flex-col gap-3 pt-1">
                {steps}
                {puzzleSpots.length > 0 && rows(puzzleSpots, spots.length)}
              </div>
            </details>
          )}
          {puzzleSpots.length > 0 && (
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
