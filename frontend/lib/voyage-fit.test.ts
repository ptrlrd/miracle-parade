import { describe, expect, it, vi } from "vitest";
import { ISLET_NAMES } from "./voyage-names.fixture";
import { labelNames } from "./voyage-names";
import { VOYAGE_SPOTS } from "./voyage-spots";
import { fitLabels, labelClashes, measuredClashes, pinClashes, squareAround } from "./voyage-hit";

vi.setConfig({ testTimeout: 60_000 });

const MAPS: Record<string, { ratio: number; station: [number, number] }> = {
  "hexia-h83": { ratio: 1006 / 966, station: [0.4291, 0.5919] },
  "season-of-snowfall-h84": { ratio: 1246 / 1020, station: [0.5164, 0.5683] },
  "taffeh-t31": { ratio: 990 / 958, station: [0.428, 0.415] },
};

function measureFor(fontPx: number): (text: string) => number {
  return (text) =>
    [...text].reduce(
      (sum, char) => sum + (/[\u3000-\u9fff\uff00-\uffef]/.test(char) ? 1 : 0.62) * fontPx * 1.07,
      0,
    );
}

function fitFor(zone: string, language: string, viewport: number) {
  const map = MAPS[zone];
  const roomy = viewport >= 640;
  const width = roomy ? 736 : viewport - 64;
  const height = width / map.ratio;
  const names = ISLET_NAMES[language][zone];
  const shown = labelNames(Object.values(names));
  const spots = Object.entries(names).map(([id, name]) => ({
    id,
    text: shown.get(name) ?? name,
    x: VOYAGE_SPOTS[zone][Number(id)][0],
    y: VOYAGE_SPOTS[zone][Number(id)][1],
  }));
  const station = { x: map.station[0] * width, y: map.station[1] * height };
  const fit = fitLabels(spots, width, height, {
    fontPx: roomy ? 15 : 13.5,
    iconPx: roomy ? 44 : 36,
    stationPx: roomy ? 36 : 32,
    maxWidth: width * (roomy ? 0.2 : 0.26),
    station,
    measureFor,
  });
  return { fit, width, height, station };
}

describe("labels on the three voyage maps", () => {
  for (const viewport of [360, 390, 430, 1280]) {
    for (const language of Object.keys(ISLET_NAMES)) {
      for (const zone of Object.keys(MAPS)) {
        it(`${zone} in ${language} at ${viewport}px has no overlaps`, () => {
          const { fit, width, height, station } = fitFor(zone, language, viewport);
          const block = squareAround(station, fit.stationPx);
          expect(pinClashes(fit.placed, fit.metrics.iconPx, block)).toBe(0);
          expect(labelClashes(fit.placed, fit.metrics.iconPx, width, height, block, fit.hidden).size).toBe(0);
          expect(fit.placed).toHaveLength(12);
          expect(fit.hidden.size).toBeLessThanOrEqual(4);
        });
      }
    }
  }

  it("leaves the desktop maps at full size with every label shown", () => {
    for (const language of Object.keys(ISLET_NAMES)) {
      for (const zone of Object.keys(MAPS)) {
        const { fit } = fitFor(zone, language, 1280);
        expect(fit.metrics.iconPx).toBe(44);
        expect(fit.metrics.fontPx).toBe(15);
        expect(fit.hidden.size).toBe(0);
      }
    }
  });

  it("keeps the label text at least 10.5px on a phone", () => {
    for (const zone of Object.keys(MAPS)) {
      expect(fitFor(zone, "deu", 360).fit.metrics.fontPx).toBeGreaterThanOrEqual(10.5);
    }
  });
});

describe("labels measured on the page", () => {
  const station = squareAround({ x: 10, y: 10 }, 10);

  it("keeps labels that touch nothing", () => {
    const items = [
      { id: "a", rect: { left: 40, top: 40, right: 80, bottom: 54 } },
      { id: "b", rect: { left: 40, top: 70, right: 80, bottom: 84 } },
    ];
    expect(measuredClashes(items, [{ x: 150, y: 150 }], 30, 200, 200, station).size).toBe(0);
  });

  it("keeps a long label that only grazes its own icon by a rounding error", () => {
    const long = { id: "long", rect: { left: 60, top: 114.98, right: 180, bottom: 131.5 } };
    expect(measuredClashes([long], [{ x: 120, y: 100 }], 30, 200, 200, station).size).toBe(0);
    const over = { id: "over", rect: { left: 60, top: 114, right: 180, bottom: 131.5 } };
    expect([...measuredClashes([over], [{ x: 120, y: 100 }], 30, 200, 200, station)]).toEqual(["over"]);
  });

  it("hides the label that sits on a pin, another label, the station or the edge", () => {
    const onPin = { id: "pin", rect: { left: 100, top: 100, right: 140, bottom: 114 } };
    const onLabel = [
      { id: "x", rect: { left: 40, top: 40, right: 80, bottom: 54 } },
      { id: "y", rect: { left: 60, top: 44, right: 100, bottom: 58 } },
    ];
    const onStation = { id: "st", rect: { left: 4, top: 4, right: 30, bottom: 18 } };
    const offEdge = { id: "edge", rect: { left: 170, top: 100, right: 215, bottom: 114 } };
    expect([...measuredClashes([onPin], [{ x: 120, y: 107 }], 30, 200, 200, station)]).toEqual(["pin"]);
    expect(measuredClashes(onLabel, [], 30, 200, 200, station).size).toBe(1);
    expect([...measuredClashes([onStation], [], 30, 200, 200, station)]).toEqual(["st"]);
    expect([...measuredClashes([offEdge], [], 30, 200, 200, station)]).toEqual(["edge"]);
  });
});
