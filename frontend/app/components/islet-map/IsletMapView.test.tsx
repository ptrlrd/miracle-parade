import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const help = vi.hoisted(() => ({ open: false }));
vi.mock("./use-help-open", () => ({ useHelpOpen: () => help.open }));

import { IsletMapView, type ShownSpot } from "./IsletMapView";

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

function render(spots: ShownSpot[], helpSpots: ShownSpot[]): string {
  return renderToStaticMarkup(
    <IsletMapView
      size={{ w: WIDTH, h: WIDTH }}
      degrees={0}
      width={WIDTH}
      art={{ light: "/light.svg", dark: "/dark.svg" }}
      words={{ alt: "Map", spots: "Spots", failed: "Failed", show: "Show", hide: "Hide", revealed: "More spots" }}
      landmarks={[]}
      dots={{ size: 0, at: [] }}
      spots={spots}
      helpSpots={helpSpots}
      steps={null}
      below={null}
      legend={null}
    />,
  );
}

const onMap = (page: string) =>
  [...page.matchAll(/aria-label="([^"]*)"[^>]*data-spot="[^"]*"[^>]*style="left:([\d.]+)%/g)].map(([, label, left]) => [
    label,
    (Number(left) / 100) * WIDTH,
  ]);

describe("spots that give the puzzle away", () => {
  const plain = spot("a", "star", 0.2);
  const inHelp = [spot("b", "star", 0.5, true), spot("c", "puzzle", 0.5)];

  beforeEach(() => {
    help.open = false;
  });

  it("are not on the map, spoken or numbered while the help is closed", () => {
    const page = render([plain], inHelp);
    expect(onMap(page)).toEqual([["star a", 80]]);
    expect(page.replace(/<details.*<\/details>/, "")).not.toMatch(/star b|puzzle c|spot-b|spot-c|More spots/);
  });

  it("join the map, numbered on, with the star clear of the puzzle spot, once the help is open", () => {
    help.open = true;
    const page = render([plain], inHelp);
    expect(onMap(page)).toEqual([
      ["1. star a", 80],
      ["2. star b", 234],
      ["3. puzzle c", 200],
    ]);
    expect(page).toContain("More spots");
  });

  it("leave a star that hides nothing exactly where it was, even on a puzzle spot", () => {
    const near = spot("d", "star", 0.5);
    help.open = true;
    expect(onMap(render([near], [spot("c", "puzzle", 0.5)]))).toEqual([
      ["1. star d", 200],
      ["2. puzzle c", 200],
    ]);
  });
});
