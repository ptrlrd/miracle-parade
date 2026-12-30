import type { ReactElement } from "react";
import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Voices } from "@/i18n/voices";
import eng from "@/messages/eng.json";
import type { Islet, IsletMap, IsletSpot } from "@/types/game-data";

vi.mock("@/i18n/navigation", () => ({ Link: () => null, useRouter: () => ({}), usePathname: () => "/" }));
vi.mock("@/app/components/shell/PageMessages", () => ({ PageMessages: () => null }));
vi.mock("./use-help-open", () => ({ useHelpOpen: () => true }));
vi.mock("./MarkSpotsEntry", () => ({ MarkSpotsEntry: () => null }));

import { isletMapSection } from "./islet-map-section";

const say = ((key: string) => ({
  t: Object.assign(() => key, { markup: () => key }),
  locale: "eng",
})) as unknown as Voices["say"];
const art = { light: "a.webp", dark: "b.webp" };
const map = {
  art,
  size: { w: 100, h: 100 },
  world: { minX: 0, maxX: 10, minZ: 0, maxZ: 10 },
  pixelsPerUnit: 10,
  surfaces: ["ground", "water"],
  floors: [],
  levels: 2,
  features: ["waterfall"],
  landmarks: [],
} as unknown as IsletMap;
const tilted: IsletMap["tilted"] = {
  art,
  art2x: art,
  size: { w: 100, h: 100 },
  left: { x: 0.1, z: 0, at: 0 },
  top: { x: 0, y: -0.1, z: -0.1, at: 1 },
  sight: { x: 0, z: -1 },
  ground: { cell: 1, minX: 0, minZ: 0, heights: [0], rows: ["10a"] },
};

function page(shown: IsletMap, spots: IsletSpot[] = []): string {
  const section = isletMapSection({
    entity: { id: "islet.sample", map: shown, spots } as unknown as Islet,
    name: () => "Sample",
    neighbor: null,
    crops: [],
    steps: null,
    say,
    locale: "jpn",
  });
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="eng" messages={eng} timeZone="UTC">
      {section?.body as ReactElement}
    </NextIntlClientProvider>,
  );
}

const swatches = (html: string, hiddenIn: string) =>
  [...html.matchAll(new RegExp(`data-map-view=${hiddenIn}\\]_&amp;\\]:hidden"><svg.*?</svg>`, "g"))].map(([part]) =>
    [...part.matchAll(/var\(--map-([\w-]+)\)/g)].map(([, token]) => token),
  );

describe("the islet map legend", () => {
  it("shows a step and a waterfall the way the chosen view draws them", () => {
    const html = page({ ...map, tilted });
    expect(swatches(html, "flat")).toEqual([["land-1", "wall"], ["water", "fall"]]);
    expect(swatches(html, "tilted")).toEqual([["land-1", "cliff"], ["water", "fall"]]);
  });

  it("shows only the top-down swatches when there is no tilted map", () => {
    expect(page(map)).toContain("--map-cliff");
    expect(page(map)).not.toMatch(/--map-wall|data-map-view=tilted/);
  });
});

describe("the ground in the legend", () => {
  it("has an entry of its own on a map with a single level", () => {
    const level = page({ ...map, levels: 1 });
    expect(level).toContain("--map-land-0");
    expect(level).toContain("isletMap.legend.land");
    expect(level).not.toContain("isletMap.legend.ground");
    expect(page(map)).not.toContain("isletMap.legend.land");
  });
});

describe("a spot nobody has confirmed", () => {
  const spot = (type: IsletSpot["type"], sure: boolean): IsletSpot => ({ id: `${type}-1`, type, x: 5, z: 5, sure });

  it("says so on its pin and in the list, and a confirmed one does not", () => {
    for (const type of ["star", "puzzle"] as const) {
      const open = page(map, [spot(type, false)]);
      expect(open).toContain("isletMap.unsure");
      expect(open).toContain("isletMap.notConfirmed");
      const settled = page(map, [spot(type, true)]);
      expect(settled).toContain(`isletMap.spot.${type}`);
      expect(settled).not.toMatch(/isletMap\.(unsure|notConfirmed)/);
    }
  });
});

describe("the words of a spot", () => {
  const spot = (id: string, x: number, note?: string, type: IsletSpot["type"] = "star"): IsletSpot => ({
    id,
    type,
    x,
    z: 5,
    sure: true,
    note: note ? { eng: note } : undefined,
  });
  const positions = (spots: IsletSpot[]) => page(map, spots).match(/isletMap\.position\.\w+/g) ?? [];

  it("say where it is on the map when another spot of its kind has the same note", () => {
    const html = page(map, [spot("a", 1, "Part of the puzzle."), spot("b", 9, "Part of the puzzle.")]);
    expect(html.match(/Part of the puzzle\./g)).toHaveLength(2);
    expect(html).toContain("isletMap.position.left");
    expect(html).toContain("isletMap.position.right");
  });

  it("leave the position out when the note is its own", () => {
    expect(positions([spot("a", 1, "By the pond."), spot("b", 9, "By the tree.")])).toEqual([]);
    expect(positions([spot("a", 1, "By the pond."), spot("b", 9, "By the pond.", "puzzle")])).toEqual([]);
  });

  it("are the position alone when there is no note", () => {
    expect(positions([spot("a", 1), spot("b", 9, "By the tree.")])).toEqual(["isletMap.position.left"]);
  });
});

describe("a chest on the map", () => {
  const chest: IsletSpot = { id: "chest-1", type: "chest", x: 5, z: 5, sure: true, note: { eng: "By the lantern." } };

  it("has a pin, its note and no picture box unless there is a picture", () => {
    const plain = page(map, [chest]);
    expect(plain).toContain('data-spot="chest-1"');
    expect(plain).toContain("By the lantern.");
    expect(plain).not.toContain("prose-wiki");
    const shown = page(map, [{ ...chest, picture: "icons/guides/islets/garden-rare-chest.webp" }]);
    expect(shown).toContain('src="https://cdn.miracleparade.com/icons/guides/islets/garden-rare-chest.webp"');
  });
});

describe("words that are not translated yet", () => {
  it("are marked as English in the switch and the captions", () => {
    const html = page({ ...map, tilted });
    for (const key of ["view.title", "view.tilted", "view.flat"]) {
      expect(html).toContain(`<span lang="en">isletMap.${key}</span>`);
    }
    expect(html).toMatch(/<p lang="en"[^>]*>isletMap\.mayBeTurned<\/p>/);
  });
});
