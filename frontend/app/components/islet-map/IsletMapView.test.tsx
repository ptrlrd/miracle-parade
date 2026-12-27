import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const help = vi.hoisted(() => ({ open: false }));
vi.mock("./use-help-open", () => ({ useHelpOpen: () => help.open }));

import { IsletMapView, type ShownSpot, type TiltedView } from "./IsletMapView";

const WIDTH = 400;
const spot = (id: string, type: ShownSpot["type"], left: number, spoiler = false): ShownSpot => ({
  id,
  type,
  spoiler,
  sure: true,
  at: { left, top: 0.5 },
  label: `${type} ${id}`,
  row: <p>{id}</p>,
});

function render(spots: ShownSpot[], helpSpots: ShownSpot[], tilted?: TiltedView): string {
  return renderToStaticMarkup(
    <IsletMapView
      size={{ w: WIDTH, h: WIDTH }}
      degrees={0}
      width={WIDTH}
      art={{ light: "/light.svg", dark: "/dark.svg" }}
      words={{ alt: "Map", spots: "Spots", failed: "Failed", show: "Show", hide: "Hide", revealed: "More spots" }}
      landmarks={[]}
      dots={{ size: 0, at: [] }}
      tilted={tilted}
      spots={spots}
      helpSpots={helpSpots}
      steps={null}
      caption={<p>May be turned</p>}
      below={<p>Mark spots</p>}
      legend={null}
    />,
  );
}

const onMap = (page: string) =>
  [
    ...page.matchAll(
      /aria-label="([^"]*)"[^>]*data-spot="[^"]*"[^>]*style="left:([\d.]+)%;top:([\d.]+)%;margin-left:([-\d.]+)(?:px)?;margin-top:([-\d.]+)/g,
    ),
  ].map(([, label, left, top, x, y]) => ({
    label,
    place: [(Number(left) / 100) * WIDTH, (Number(top) / 100) * WIDTH],
    head: { x: Number(x), y: Number(y) },
  }));
const placesOf = (page: string) => onMap(page).map(({ label, place }) => [label, place[0]]);
const reach = ({ head }: { head: { x: number; y: number } }) => Math.hypot(head.x, head.y);

describe("spots that give the puzzle away", () => {
  const plain = spot("a", "star", 0.2);
  const inHelp = [spot("b", "star", 0.5, true), spot("c", "puzzle", 0.5)];

  beforeEach(() => {
    help.open = false;
  });

  it("are not on the map, spoken or numbered while the help is closed", () => {
    const page = render([plain], inHelp);
    expect(placesOf(page)).toEqual([["star a", 80]]);
    expect(page.replace(/<details.*<\/details>/, "")).not.toMatch(/star b|puzzle c|spot-b|spot-c|More spots/);
  });

  it("join the map, numbered on, side by side on one stalk to the place they share, once the help is open", () => {
    help.open = true;
    const page = render([plain], inHelp);
    expect(placesOf(page)).toEqual([
      ["1. star a", 80],
      ["2. star b", 200],
      ["3. puzzle c", 200],
    ]);
    expect(onMap(page).map((pin) => reach(pin) > 24)).toEqual([false, true, true]);
    expect(page.match(/data-stalk="seen"/g)).toHaveLength(1);
    expect(page).toContain("More spots");
  });

  it("uncover the place of a star that was already shown there, and it uncovers theirs", () => {
    help.open = true;
    const spots = [[spot("d", "star", 0.5)], [spot("c", "puzzle", 0.5)]] as const;
    const [star, puzzle] = onMap(render([...spots[0]], [...spots[1]]));
    expect(star.place).toEqual([200, 200]);
    expect(reach(star)).toBeGreaterThan(24);
    expect(puzzle.place).toEqual([200, 200]);
    expect(reach(puzzle)).toBeGreaterThan(24);
    help.open = false;
    expect(reach(onMap(render([...spots[0]], [...spots[1]]))[0])).toBe(0);
  });
});

describe("the map picture", () => {
  it("keeps the pins hidden, with nothing moving, until the picture has loaded", () => {
    expect(render([spot("a", "star", 0.5)], [])).toMatch(/<div class="absolute inset-0 invisible"><a [^>]*data-spot="a"/);
  });
});

describe("the tilted map", () => {
  const tilted: TiltedView = {
    size: { w: WIDTH, h: WIDTH },
    width: WIDTH,
    headRoom: 12,
    art: { light: "/tilted.webp", dark: "/tilted-dark.webp" },
    art2x: { light: "/tilted-2x.webp", dark: "/tilted-dark-2x.webp" },
    dots: { size: 0, at: [] },
    words: {
      alt: "Angled",
      title: { text: "Map view", lang: "en" },
      tilted: { text: "Tilted", lang: "en" },
      flat: { text: "Von oben" },
      behind: { text: "Dashed means behind", lang: "en" },
    },
  };
  const placed = (id: string, type: ShownSpot["type"], behind: boolean, spoiler = false): ShownSpot => ({
    ...spot(id, type, 0.1, spoiler),
    tilted: { at: { left: 0.5, top: 0.5 }, behind, label: `${type} ${id}${behind ? " behind" : ""}` },
  });
  const pins = (page: string) =>
    [...page.matchAll(/data-spot="(\w+)"[^>]*style="left:([\d.]+)%;top:([\d.]+)%;margin-left:([-\d.]+)(?:px)?;margin-top:([-\d.]+)px/g)].map(
      ([, id, ...numbers]) => [id, ...numbers.map((value) => Math.round(Number(value)))],
    );

  beforeEach(() => {
    help.open = false;
  });

  it("is shown first, with a switch and only its own picture", () => {
    const page = render([placed("a", "star", false)], [], tilted);
    expect(page).toMatch(/<input type="radio"[^>]*checked=""[^>]*value="tilted"/);
    expect(page).toContain('value="flat"');
    expect(page).toContain("/tilted-2x.webp 2x");
    expect(page).not.toContain("/light.svg");
    expect(render([spot("a", "star", 0.5)], [])).not.toContain('type="radio"');
  });

  it("marks words that fall back to English, and only those", () => {
    const page = render([placed("a", "star", true)], [], tilted);
    expect(page).toContain('<span lang="en">Map view</span></legend>');
    expect(page).toContain('<span lang="en">Tilted</span>');
    expect(page).toContain('<span class="break-keep">Von oben</span>');
    expect(page).toContain('<span lang="en">Dashed means behind</span>');
  });

  it("stands a pin above its place and marks one behind higher ground with a longer dashed stalk", () => {
    const seen = render([placed("a", "star", false)], [], tilted);
    expect(pins(seen)).toEqual([["a", 50, 50, 0, -32]]);
    expect(seen).not.toMatch(/data-stalk="behind"|Dashed means behind/);
    const behind = render([placed("a", "star", true)], [], tilted);
    expect(pins(behind)).toEqual([["a", 50, 50, 0, -48]]);
    expect(behind).toMatch(/data-stalk="behind"[^]*Dashed means behind/);
    expect(behind).toContain('aria-label="star a behind"');
  });

  it("gives no sign of a spoiler, not even its stalk, until the help is open", () => {
    const inHelp = [placed("b", "star", true, true), placed("c", "puzzle", false)];
    const closed = render([], inHelp, tilted);
    expect(closed).not.toMatch(/data-stalk|data-spot|Dashed means behind/);
    help.open = true;
    const open = render([], inHelp, tilted);
    expect(open.match(/data-stalk=/g)).toHaveLength(1);
    expect(open).toMatch(/data-stalk="behind"[^]*?<circle r="3"[^>]*class="fill-highlight"/);
    const [star, puzzle] = pins(open) as [string, number, number, number, number][];
    expect([star, puzzle].map((pin) => pin.slice(0, 3))).toEqual([["b", 50, 50], ["c", 50, 50]]);
    expect(Math.hypot(star[3] - puzzle[3], star[4] - puzzle[4])).toBe(44);
  });
});
