import { existsSync, readFileSync } from "node:fs";
import { cloneElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Voices } from "@/i18n/voices";
import { badgeRect, NUMBER_AT, pinRect } from "@/lib/islet-pins";
import { overlapArea, type Point, type Rect } from "@/lib/voyage-hit";
import type { Islet, IsletMap, IsletSpot } from "@/types/game-data";

const help = vi.hoisted(() => ({ open: false }));
vi.mock("./use-help-open", () => ({ useHelpOpen: () => help.open }));
vi.mock("@/i18n/navigation", () => ({ Link: () => null, useRouter: () => ({}), usePathname: () => "/" }));
vi.mock("@/app/components/shell/PageMessages", () => ({ PageMessages: () => null }));
vi.mock("./MarkSpotsEntry", () => ({ MarkSpotsEntry: () => null }));

import type { IsletMapView, TiltedView } from "./IsletMapView";
import { isletMapSection } from "./islet-map-section";

const FILE = process.env.ISLET_MAPS_FILE ?? "";
const WIDTHS = [324, 354, 400];
const VIEWS = ["tilted", "flat"] as const;
const MOST_PIN_ON_PIN = 0.01;
const MOST_PIN_ON_BADGE = 0.05;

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
  const marks = (name: string) =>
    [
      ...page.matchAll(
        new RegExp(`data-${name}="([^"]*)"[^>]*style="left:([-\\d.]+)%;top:([-\\d.]+)%;margin-left:([-\\d.]+)(?:px)?;margin-top:([-\\d.]+)(?:px)?`, "g"),
      ),
    ].map(([, id, ...at]) => {
      const [left, top, x, y] = at.map(Number);
      return { id, at: { x: (left / 100) * wide + x, y: ((top / 100) * wide) / ratio + y } };
    });
  return { pins: marks("spot"), badges: marks("landmark") };
}

const areaOf = (rect: Rect) => (rect.right - rect.left) * (rect.bottom - rect.top);
const covered = (under: Rect, over: Rect) => overlapArea(under, over) / Math.min(areaOf(under), areaOf(over));

function overlaps(element: ViewElement, name: string) {
  const { spots, helpSpots, landmarks } = element.props;
  const found: { where: string; pin: number; badge: number; stolen: boolean }[] = [];
  for (const view of VIEWS) {
    for (const open of [false, true]) {
      for (const column of WIDTHS) {
        help.open = open;
        const { pins, badges } = drawn(element, view, column);
        expect(pins).toHaveLength(spots.length + (open ? helpSpots.length : 0));
        expect(badges).toHaveLength(landmarks.length);
        const box = ({ at }: { at: Point }) => pinRect(at, pins.length > 1);
        const pairs = pins.flatMap((one, at) => pins.slice(at + 1).map((two) => covered(box(one), box(two))));
        const hidden = pins.flatMap((pin) => badges.map(({ at }) => covered(badgeRect(at), box(pin))));
        const stolen = pins.some((pin) => {
          const number = { x: pin.at.x + NUMBER_AT.x, y: pin.at.y + NUMBER_AT.y };
          const far = ({ at }: { at: Point }) => Math.hypot(at.x - number.x, at.y - number.y);
          return pins.some((other) => far(other) < far(pin));
        });
        found.push({
          where: `${name} ${view} ${open ? "open" : "closed"} ${column}`,
          pin: Math.max(0, ...pairs),
          badge: Math.max(0, ...hidden),
          stolen,
        });
      }
    }
  }
  return found;
}

const facts: { key: string; game: { map: FileMap } }[] = existsSync(FILE)
  ? JSON.parse(readFileSync(FILE, "utf8")).facts
  : [];

describe.skipIf(facts.length === 0)("every islet in the import file", () => {
  beforeEach(() => {
    help.open = false;
  });

  it("keeps every pin, its number and every landmark badge readable, in both views, help open or not", () => {
    const all = facts.flatMap(({ key, game }) => overlaps(mapElement(key, game.map), key));
    expect(facts).toHaveLength(44);
    expect(all.filter(({ stolen }) => stolen)).toEqual([]);
    expect(all.filter(({ pin }) => pin > MOST_PIN_ON_PIN)).toEqual([]);
    expect(all.filter(({ badge }) => badge > MOST_PIN_ON_BADGE)).toEqual([]);
  });
});
