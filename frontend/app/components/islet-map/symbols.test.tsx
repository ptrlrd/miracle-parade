import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LANDMARK_TYPES, SPOT_TYPES, type SpotType } from "@/types/game-data";

const pictures = vi.hoisted(() => ({ load: true }));
vi.mock("./use-icon", () => ({ useIcon: (src?: string) => (pictures.load && src ? { src } : null) }));

import { LandmarkBadge, SpotSymbol } from "./symbols";

const pin = (type: SpotType, more = {}) => renderToStaticMarkup(<SpotSymbol type={type} number={7} {...more} />);
const badges = () =>
  LANDMARK_TYPES.flatMap((type) => (type === "crop" ? [] : [{ type, html: renderToStaticMarkup(<LandmarkBadge type={type} />) }]));
const DASHED = 'stroke-dasharray="4 3"';

describe("islet map pictures", () => {
  beforeEach(() => {
    pictures.load = true;
  });

  it("puts the game picture under the number", () => {
    for (const [type, more] of [["star", {}], ["chest", {}], ["neighbor", { icon: "/glenn.webp" }]] as const) {
      const html = pin(type, more);
      expect(html.indexOf("<img")).toBeGreaterThan(0);
      expect(html.indexOf(">7<")).toBeGreaterThan(html.indexOf("<img"));
    }
    expect(pin("star")).toContain("/icons/islet-map/star.webp");
  });

  it("draws the plain pin when the picture does not load, still numbered and telling the kinds apart", () => {
    pictures.load = false;
    const plain = SPOT_TYPES.map((type) => pin(type));
    expect(new Set(plain).size).toBe(SPOT_TYPES.length);
    for (const html of plain) {
      expect(html).not.toContain("<img");
      expect(html).toContain(">7<");
    }
  });

  it("outlines a spot with dashes only while it is not confirmed, with a picture or without", () => {
    for (const load of [true, false]) {
      pictures.load = load;
      expect(pin("star", { sure: false })).toContain(DASHED);
      expect(pin("star", { sure: true })).not.toContain(DASHED);
    }
  });

  it("gives landmarks their picture, or a drawn sign when there is none", () => {
    const pictured = badges().filter(({ html }) => html.includes("<img"));
    expect(pictured.map(({ type }) => type)).toEqual(["waterwheel", "shells", "aquarium", "sentinel"]);
    expect(badges().every(({ html }) => html.includes("<img") !== html.includes("<path"))).toBe(true);
    pictures.load = false;
    expect(badges().every(({ html }) => html.includes("<path") && !html.includes("<img"))).toBe(true);
  });
});
