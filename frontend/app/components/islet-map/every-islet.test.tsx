import { existsSync, readFileSync } from "node:fs";
import { cloneElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Voices } from "@/i18n/voices";
import { shareOf, type Share } from "@/lib/islet-map";
import { badgeRect, footRect, NUMBER_AT, pinRect } from "@/lib/islet-pins";
import { squareAround, type Point, type Rect } from "@/lib/voyage-hit";
import type { Islet, IsletMap, IsletSpot } from "@/types/game-data";

const help = vi.hoisted(() => ({ open: false }));
vi.mock("./use-help-open", () => ({ useHelpOpen: () => help.open }));
vi.mock("@/i18n/navigation", () => ({ Link: () => null, useRouter: () => ({}), usePathname: () => "/" }));
vi.mock("@/app/components/shell/PageMessages", () => ({ PageMessages: () => null }));
vi.mock("./MarkSpotsEntry", () => ({ MarkSpotsEntry: () => null }));

import type { IsletMapView, TiltedView } from "./IsletMapView";
import { isletMapSection } from "./islet-map-section";

const FILE = process.env.ISLET_MAPS_FILE ?? "";
const COLUMN_AT = { 360: 324, 390: 354, 430: 394, 768: 400, 1440: 400 };
const VIEWS = ["tilted", "flat"] as const;
const DOT_RING = 1;
const ROUNDING = 0.1;

type FileMap = IsletMap & { spots: Record<string, Omit<IsletSpot, "id">> };
type ViewElement = ReactElement<Parameters<typeof IsletMapView>[0]>;

const speech = { t: Object.assign((key: string) => key, { markup: (key: string) => key, rich: (key: string) => key }), locale: "eng" };
const say = (() => ({ ...speech, list: String, format: {} })) as unknown as Voices["say"];

function mapElement(islet: string, map: FileMap): ViewElement {
  const spots = Object.entries(map.spots).map(([id, spot]) => ({ id, ...spot, picture: undefined }));
  const section = isletMapSection({
    entity: { id: islet, map, spots } as unknown as Islet,
    name: () => islet,
    neighbor: null,
    crops: [],
    steps: null,
    say,
    locale: "eng",
  });
  return (section?.body as ReactElement<{ children: ViewElement[] }>).props.children[0];
}

function drawn(element: ViewElement, view: (typeof VIEWS)[number], column: number) {
  const { tilted, width, size } = element.props;
  const wide = Math.min(column, (view === "tilted" && tilted?.width) || width);
  const page = renderToStaticMarkup(
    cloneElement(element, {
      width: wide,
      tilted: view === "tilted" ? ({ ...tilted, width: wide } as TiltedView) : undefined,
    }),
  );
  const ratio = view === "tilted" && tilted ? tilted.size.w / tilted.size.h : size.w / size.h;
  const height = wide / ratio;
  const marks = (name: string) =>
    [
      ...page.matchAll(
        new RegExp(`data-${name}="([^"]*)"[^>]*style="left:([-\\d.]+)%;top:([-\\d.]+)%;margin-left:([-\\d.]+)(?:px)?;margin-top:([-\\d.]+)(?:px)?`, "g"),
      ),
    ].map(([, id, ...numbers]) => {
      const [left, top, x, y] = numbers.map(Number);
      const foot = { x: (left / 100) * wide, y: (top / 100) * height };
      return { id, foot, at: { x: foot.x + x, y: foot.y + y }, aside: x !== 0 || y !== 0 };
    });
  const dots = [
    ...page.matchAll(/data-landmark="crop" style="left:([-\d.]+)%;top:([-\d.]+)%;width:([\d.]+)%"/g),
  ].map(([, ...numbers]) => {
    const [left, top, size] = numbers.map((value) => Number(value) / 100);
    return squareAround({ x: left * wide, y: top * height }, size * wide + DOT_RING * 2);
  });
  const stalks = page.match(/data-stalk=/g)?.length ?? 0;
  return { pins: marks("spot"), badges: marks("landmark"), dots, stalks, wide, height };
}

const most = (values: readonly number[]) => Math.max(0, ...values);
const depth = (one: Rect, two: Rect) =>
  Math.max(
    0,
    Math.min(
      Math.min(one.right, two.right) - Math.max(one.left, two.left),
      Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top),
    ),
  );
const deepestPair = (rects: readonly Rect[]) =>
  most(rects.flatMap((one, at) => rects.slice(at + 1).map((two) => depth(one, two))));

function measured(element: ViewElement, name: string) {
  const { spots, helpSpots, landmarks } = element.props;
  return VIEWS.flatMap((view) =>
    [false, true].flatMap((open) =>
      Object.entries(COLUMN_AT).map(([screen, column]) => {
        help.open = open;
        const { pins, badges, dots, stalks, wide, height } = drawn(element, view, column);
        const heads = [
          ...pins.map((pin) => ({ ...pin, rect: pinRect(pin.at, pins.length > 1) })),
          ...badges.map((badge) => ({ ...badge, rect: badgeRect(badge.at) })),
        ];
        const shown = open ? [...spots, ...helpSpots] : spots;
        const places = [...shown, ...landmarks].map((mark) => {
          const { left, top } = (view === "tilted" && mark.tilted?.at) || mark.at;
          return { x: left * wide, y: top * height };
        });
        expect(pins).toHaveLength(shown.length);
        expect(badges).toHaveLength(landmarks.length);
        expect(dots).toHaveLength(element.props.dots.at.length);
        expect(stalks).toBe(heads.filter(({ aside }) => aside).length);
        heads.forEach(({ foot }, at) => {
          expect(Math.hypot(foot.x - places[at].x, foot.y - places[at].y)).toBeLessThan(ROUNDING);
        });
        const covers = (rects: readonly Rect[]) =>
          most(heads.flatMap(({ rect }) => rects.map((place) => depth(rect, place))));
        const covered = (from: number, to: number) =>
          most(
            heads.flatMap(({ rect, aside }, own) =>
              places
                .map((place, at) => ({ place, at }))
                .slice(from, to)
                .filter(({ at }) => at !== own || aside)
                .map(({ place }) => depth(rect, footRect(place))),
            ),
          );
        const numberTaken = pins.some((pin) => {
          const number = { x: pin.at.x + NUMBER_AT.x, y: pin.at.y + NUMBER_AT.y };
          const far = ({ at }: { at: Point }) => Math.hypot(at.x - number.x, at.y - number.y);
          return pins.some((other) => far(other) < far(pin));
        });
        return {
          where: `${name} ${view} ${open ? "open" : "closed"} ${screen}`,
          numberTaken,
          touching: deepestPair(heads.map(({ rect }) => rect)),
          overSpot: covered(0, pins.length),
          overLandmark: covered(pins.length, places.length),
          overCrop: covers(dots),
          outside: most(heads.flatMap(({ at }) => [-at.x, at.x - wide, at.y - height])),
          longest: most(heads.map(({ at, foot }) => Math.hypot(at.x - foot.x, at.y - foot.y))),
        };
      }),
    ),
  );
}

const HIDDEN_IN = { tilted: "data-map-view=tilted", flat: "data-map-view=flat" };

function wordsOf(element: ViewElement, view: (typeof VIEWS)[number]): string[] {
  const { spots, helpSpots } = element.props;
  return [...spots, ...helpSpots].flatMap(({ row }) =>
    [...renderToStaticMarkup(row).matchAll(/<p class="([^"]*)"[^>]*>(.*?)<\/p>/g)]
      .filter(([, className, text]) => text.includes("isletMap.position") && !className.includes(HIDDEN_IN[view]))
      .map(([, , text]) => text),
  );
}

const facts: { key: string; game: { map: FileMap } }[] = existsSync(FILE)
  ? JSON.parse(readFileSync(FILE, "utf8")).facts
  : [];

describe.skipIf(facts.length === 0)("every islet in the import file", () => {
  beforeEach(() => {
    help.open = false;
  });

  const elements = facts.map(({ key, game }) => ({ key, map: game.map, element: mapElement(key, game.map) }));

  it("keeps every pin, badge, place and crop square in sight, in both views, help open or not", { timeout: 60_000 }, () => {
    const all = elements.flatMap(({ key, element }) => measured(element, key));
    expect(facts).toHaveLength(44);
    expect(all).toHaveLength(44 * VIEWS.length * 2 * Object.keys(COLUMN_AT).length);
    if (process.env.ISLET_MAPS_REPORT) {
      for (const kind of ["touching", "overSpot", "overLandmark", "overCrop", "outside", "longest"] as const) {
        const [worst] = [...all].sort((a, b) => b[kind] - a[kind]);
        console.log(`${kind}: ${worst[kind].toFixed(2)} px, ${worst.where}`);
      }
    }
    expect(all.filter(({ numberTaken }) => numberTaken)).toEqual([]);
    for (const kind of ["touching", "overSpot", "overLandmark", "overCrop", "outside"] as const) {
      expect(all.filter((found) => found[kind] > 0).map((found) => `${found.where}: ${found[kind]}`), kind).toEqual([]);
    }
  });

  it("marks landmarks at their own places on the top-down map", () => {
    for (const { map, element } of elements) {
      const places = map.landmarks.filter(({ type }) => type !== "crop").map((mark): Share => shareOf(map, 0, mark));
      expect(element.props.landmarks.map(({ at }) => at)).toEqual(places);
    }
  });

  it.each(VIEWS)("tells apart by their words all spots without a note (%s)", (view) => {
    const words = elements.map(({ element }) => wordsOf(element, view));
    expect(words.flat().length).toBeGreaterThan(0);
    for (const each of words) expect(new Set(each).size).toBe(each.length);
  });
});
