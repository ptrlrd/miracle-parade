import { existsSync, readFileSync } from "node:fs";
import { cloneElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Voices } from "@/i18n/voices";
import { shareOf, type Share } from "@/lib/islet-map";
import { badgeRect, footRect, NUMBER_AT, pinRect } from "@/lib/islet-pins";
import { distance, squareAround, type Point, type Rect } from "@/lib/voyage-hit";
import type { Islet, IsletMap, IsletSpot } from "@/types/game-data";

const help = vi.hoisted(() => ({ open: false }));
vi.mock("./use-help-open", () => ({ useHelpOpen: () => help.open }));
vi.mock("@/i18n/navigation", () => ({ Link: () => null, useRouter: () => ({}), usePathname: () => "/" }));
vi.mock("@/app/components/shell/PageMessages", () => ({ PageMessages: () => null }));
vi.mock("./MarkSpotsEntry", () => ({ MarkSpotsEntry: () => null }));

import type { IsletMapView, TiltedView } from "./IsletMapView";
import { isletMapSection } from "./islet-map-section";

const FILE = process.env.ISLET_MAPS_FILE ?? "";
const COLUMN_AT = { 320: 284, 360: 324, 390: 354, 430: 394, 768: 400, 1440: 400 };
const VIEWS = ["tilted", "flat"] as const;
const DOT_RING = 1;
const ROUNDING = 0.1;
const SHARED_WITHIN = 6;
const SIDE_ROOM = 18;
const STALK_HALF = 1;
const PIN_RADIUS = 19;
const BADGE_RADIUS = 12;
const FOOT_RADIUS = 5;
const NUMBER_HALF = { x: 8.25, y: 8.25 };
const TAP = 44;
const TOWARD = 0.7;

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
  const stalks = [
    ...page.matchAll(/data-stalk="\w+" style="left:([-\d.]+)%;top:([-\d.]+)%"[^>]*><svg[^>]*><path d="([^"]*)"/g),
  ].map(([, left, top, path]) => {
    const foot = { x: (Number(left) / 100) * wide, y: (Number(top) / 100) * height };
    const lines = [...path.matchAll(/M([-\d.]+) ([-\d.]+)L([-\d.]+) ([-\d.]+)/g)].map(([, ...ends]) => {
      const [x1, y1, x2, y2] = ends.map(Number);
      return [{ x: foot.x + x1, y: foot.y + y1 }, { x: foot.x + x2, y: foot.y + y2 }] as Line;
    });
    return { foot, lines };
  });
  const taps = [...page.matchAll(/data-target="true" style="left:([-\d.]+)px;top:([-\d.]+)px;width:([\d.]+)px;height:([\d.]+)px;clip-path:polygon\(([^)]*)\)/g)].map(
    ([, , , , , polygon]) => areaOf(polygon.split(", ").map((point) => point.split(" ").map(parseFloat))),
  );
  return { pins: marks("spot"), badges: marks("landmark"), dots, stalks, taps, wide, height };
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
type Line = [Point, Point];

function areaOf(points: readonly number[][]): number {
  const twice = points.reduce((sum, [x, y], at) => {
    const [nextX, nextY] = points[(at + 1) % points.length];
    return sum + x * nextY - nextX * y;
  }, 0);
  return Math.abs(twice) / 2;
}

function gapTo([from, to]: Line, point: Point): number {
  const [x, y] = [to.x - from.x, to.y - from.y];
  const share = ((point.x - from.x) * x + (point.y - from.y) * y) / (x * x + y * y || 1);
  const on = Math.min(1, Math.max(0, share));
  return distance(point, { x: from.x + x * on, y: from.y + y * on });
}

const side = ([from, to]: Line, point: Point) =>
  Math.sign((to.x - from.x) * (point.y - from.y) - (to.y - from.y) * (point.x - from.x));
const meets = (one: Line, two: Line) =>
  side(one, two[0]) * side(one, two[1]) < 0 && side(two, one[0]) * side(two, one[1]) < 0;
const sidesOf = ({ left, top, right, bottom }: Rect): Line[] => {
  const [a, b, c, d] = [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }];
  return [[a, b], [b, c], [c, d], [d, a]];
};
const isOver = (line: Line, place: Point, radius: number) =>
  gapTo(line, place) < Math.min(radius + STALK_HALF, distance(line[0], place) * TOWARD);
const deepestPair = (rects: readonly Rect[]) =>
  most(rects.flatMap((one, at) => rects.slice(at + 1).map((two) => depth(one, two))));

function measured(element: ViewElement, name: string) {
  const { spots, helpSpots, landmarks } = element.props;
  return VIEWS.flatMap((view) =>
    [false, true].flatMap((open) =>
      Object.entries(COLUMN_AT).map(([screen, column]) => {
        help.open = open;
        const { pins, badges, dots, stalks, taps, wide, height } = drawn(element, view, column);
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
        const owned = stalks.map(({ foot, lines }) => {
          const ends = [...lines.map(([, to]) => to), ...lines.slice(1).map(([from]) => from)];
          return { foot, lines, own: heads.map((head, at) => (ends.some((end) => distance(end, head.at) < ROUNDING * 2) ? at : -1)).filter((at) => at >= 0) };
        });
        const stalkOf = (index: number) => owned.filter(({ own }) => own.includes(index));
        heads.forEach(({ aside }, at) => {
          expect(stalkOf(at)).toHaveLength(aside ? 1 : 0);
          if (aside) expect(distance(stalkOf(at)[0].foot, places[at])).toBeLessThan(SHARED_WITHIN);
        });
        const sharing = pins.flatMap((_, one) =>
          pins.map((__, two) => [one, two]).filter(([, two]) => two > one && distance(places[one], places[two]) < SHARED_WITHIN),
        );
        for (const [one, two] of sharing) expect(stalkOf(one)).toEqual(stalkOf(two));
        heads.forEach(({ foot }, at) => {
          expect(Math.hypot(foot.x - places[at].x, foot.y - places[at].y)).toBeLessThan(ROUNDING);
        });
        const marked = places.map((place, at) => stalkOf(at)[0]?.foot ?? place);
        const covers = (rects: readonly Rect[]) =>
          most(heads.flatMap(({ rect }) => rects.map((place) => depth(rect, place))));
        const covered = (from: number, to: number) =>
          most(
            heads.flatMap(({ rect, aside }, own) =>
              marked
                .map((place, at) => ({ place, at }))
                .slice(from, to)
                .filter(({ at }) => at !== own || aside)
                .map(({ place }) => depth(rect, footRect(place))),
            ),
          );
        const shapes = heads.map(({ at }, index) =>
          index < pins.length ? { at, radius: PIN_RADIUS, number: pins.length > 1 } : { at, radius: BADGE_RADIUS, number: false },
        );
        const isUnder = (line: Line, { at, radius, number }: (typeof shapes)[number]) => {
          const tab = { x: at.x + NUMBER_AT.x, y: at.y + NUMBER_AT.y };
          const box = { left: tab.x - NUMBER_HALF.x, top: tab.y - NUMBER_HALF.y, right: tab.x + NUMBER_HALF.x, bottom: tab.y + NUMBER_HALF.y };
          return gapTo(line, at) < radius + STALK_HALF || (number && sidesOf(box).some((edge) => meets(line, edge)));
        };
        const underHeads = owned.flatMap(({ lines, own }) =>
          shapes.flatMap((shape, at) => (!own.includes(at) && lines.some((line) => isUnder(line, shape)) ? [heads[at].id] : [])),
        );
        const overPlaces = owned.flatMap(({ lines, own }) => [
          ...places.flatMap((place, at) => (!own.includes(at) && lines.some((line) => isOver(line, place, FOOT_RADIUS)) ? [heads[at].id] : [])),
          ...dots.flatMap(({ left, right, top, bottom }, at) =>
            lines.some((line) => isOver(line, { x: (left + right) / 2, y: (top + bottom) / 2 }, (right - left) / 2)) ? [`crop ${at}`] : [],
          ),
        ]);
        const crossings = owned.flatMap(({ lines }, own) =>
          owned.slice(own + 1).flatMap((other) => lines.flatMap((one) => other.lines.filter((two) => meets(one, two)))),
        ).length;
        const boxes = pins.map(({ at }) => squareAround(at, TAP));
        const numberTaken = pins.some((pin) => {
          const number = { x: pin.at.x + NUMBER_AT.x, y: pin.at.y + NUMBER_AT.y };
          const far = ({ at }: { at: Point }) => Math.hypot(at.x - number.x, at.y - number.y);
          return pins.some((other) => far(other) < far(pin));
        });
        return {
          name,
          view,
          open,
          screen,
          badgesAt: badges.map(({ at }) => at),
          where: `${name} ${view} ${open ? "open" : "closed"} ${screen}`,
          numberTaken,
          touching: deepestPair(heads.map(({ rect }) => rect)),
          overSpot: covered(0, pins.length),
          overLandmark: covered(pins.length, places.length),
          overCrop: covers(dots),
          outside: most(heads.flatMap(({ at }) => [-at.x, at.x - wide, at.y - height])),
          pastScreen: most(boxes.flatMap(({ left, right }) => [-left, right - wide]).map((past) => past - SIDE_ROOM)),
          underHeads,
          overPlaces,
          crossings,
          sharing: sharing.length,
          smallestTap: Math.min(...taps),
          longest: most(heads.map(({ at, foot }) => Math.hypot(at.x - foot.x, at.y - foot.y))),
        };
      }),
    ),
  );
}

const HIDDEN_IN = { tilted: "data-map-view=tilted", flat: "data-map-view=flat" };

function wordsOf(element: ViewElement, view: (typeof VIEWS)[number]): string[] {
  const { spots, helpSpots } = element.props;
  return [...spots, ...helpSpots].map(({ type, row }) =>
    [...renderToStaticMarkup(row).matchAll(/<p class="([^"]*)"[^>]*>(.*?)<\/p>/g)]
      .filter(([, className]) => !className.includes(HIDDEN_IN[view]))
      .reduce((words: string, [, , text]) => `${words} ${text}`, type),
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

  it("keeps every pin, badge, place and crop square in sight, in both views, help open or not", { timeout: 120_000 }, () => {
    const all = elements.flatMap(({ key, element }) => measured(element, key));
    expect(facts).toHaveLength(44);
    expect(all).toHaveLength(44 * VIEWS.length * 2 * Object.keys(COLUMN_AT).length);
    if (process.env.ISLET_MAPS_REPORT) {
      for (const kind of ["touching", "overSpot", "overLandmark", "overCrop", "outside", "pastScreen", "longest"] as const) {
        const [worst] = [...all].sort((a, b) => b[kind] - a[kind]);
        console.log(`${kind}: ${worst[kind].toFixed(2)} px, ${worst.where}`);
      }
      for (const { name, view, screen, badgesAt } of all.filter(({ open }) => open)) {
        const before = all.find((other) => !other.open && other.name === name && other.view === view && other.screen === screen);
        const steps = badgesAt.map((at, badge) => distance(at, before?.badgesAt[badge] as Point)).filter((step) => step > ROUNDING);
        if (steps.length > 0) {
          console.log(`${name} ${view} ${screen}: help moves ${steps.length} of ${badgesAt.length} badges, up to ${most(steps).toFixed(0)} px`);
        }
      }
      const [smallest] = [...all].sort((a, b) => a.smallestTap - b.smallestTap);
      console.log(`smallest tap area: ${smallest.smallestTap.toFixed(0)} px2, ${smallest.where}`);
      for (const { where, underHeads, overPlaces, crossings } of all) {
        if (underHeads.length + overPlaces.length + crossings > 0) {
          console.log(`${where}: under ${underHeads.join(" ") || "none"}; over ${overPlaces.join(" ") || "none"}; crossings ${crossings}`);
        }
      }
    }
    expect(all.filter(({ numberTaken }) => numberTaken)).toEqual([]);
    expect(all.filter(({ underHeads, overPlaces }) => underHeads.length + overPlaces.length > 0)).toEqual([]);
    for (const kind of ["touching", "overSpot", "overLandmark", "overCrop", "outside", "pastScreen"] as const) {
      expect(all.filter((found) => found[kind] > 0).map((found) => `${found.where}: ${found[kind]}`), kind).toEqual([]);
    }
  });

  it("marks landmarks at their own places on the top-down map", () => {
    for (const { map, element } of elements) {
      const places = map.landmarks.filter(({ type }) => type !== "crop").map((mark): Share => shareOf(map, 0, mark));
      expect(element.props.landmarks.map(({ at }) => at)).toEqual(places);
    }
  });

  it.each(VIEWS)("tells apart by their words all spots of a map (%s)", (view) => {
    const words = elements.map(({ element }) => wordsOf(element, view));
    expect(words.flat().length).toBeGreaterThan(0);
    for (const each of words) expect(new Set(each).size).toBe(each.length);
  });
});
