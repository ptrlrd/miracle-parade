import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  CARD_THEMES,
  cardTheme,
  cardThemeFill,
  cardThemeId,
  cardThemeSwatch,
  DEFAULT_CARD_THEME,
  type CardThemeId,
} from "./card-themes";
import { marketCardModel, minimalCard } from "./market";
import { MarketCardLayout } from "./market-render";
import { SAMPLE_PASSPORT_WITH_PRICES } from "./sample";

const PICTURE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAHnOcQAAAAABJRU5ErkJggg==";

function pictures(): Map<string, string> {
  const model = marketCardModel(SAMPLE_PASSPORT_WITH_PRICES, (key) => key, (value) => String(value));
  const urls = [
    ...model.crops.flatMap((crop) => crop.icon ?? []),
    ...model.friends.flatMap((friend) => friend.icon ?? []),
    ...(model.favorite?.icon ? [model.favorite.icon] : []),
  ];
  return new Map(urls.map((url) => [url, PICTURE]));
}

function markup(format: "wide" | "tall", minimal = false): string {
  const built = marketCardModel(SAMPLE_PASSPORT_WITH_PRICES, (key) => key, (value) => String(value));
  const model = minimal ? minimalCard(built) : built;
  return renderToStaticMarkup(
    <MarketCardLayout model={model} format={format} logo={PICTURE} pictures={pictures()} theme="classic" />,
  );
}

describe("the classic passport card", () => {
  it("keeps the wide layout", () => {
    expect(markup("wide")).toMatchSnapshot();
  });
  it("keeps the tall layout", () => {
    expect(markup("tall")).toMatchSnapshot();
  });
  it("keeps the minimal layout", () => {
    expect(markup("wide", true)).toMatchSnapshot();
  });
});

type Rgba = [number, number, number, number];

function parse(color: string): Rgba {
  if (color.startsWith("#")) {
    return [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16)).concat(1) as Rgba;
  }
  const parts = (color.match(/[\d.]+/g) ?? []).map(Number);
  return [parts[0], parts[1], parts[2], parts[3] ?? 1];
}

function over(top: Rgba, bottom: Rgba): Rgba {
  const alpha = top[3];
  return [0, 1, 2].map((at) => top[at] * alpha + bottom[at] * (1 - alpha)).concat(1) as Rgba;
}

function luminance([red, green, blue]: Rgba): number {
  const [r, g, b] = [red, green, blue].map((value) => {
    const unit = value / 255;
    return unit <= 0.03928 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(foreground: Rgba, background: Rgba): number {
  const [light, dark] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

function surfaces(id: CardThemeId): { plain: Rgba[]; tile: Rgba[] } {
  const theme = cardTheme(id);
  const tone = (color: string, alpha: number, base: Rgba) => over([...parse(color).slice(0, 3), alpha] as Rgba, base);
  const plain = theme.stops.flatMap((stop) => {
    const below = [parse(stop), ...theme.tones.filter((entry) => !entry.aboveScrim).map((entry) => tone(entry.color, entry.alpha, parse(stop)))];
    const scrimmed = below.map((base) => (theme.scrim ? over(parse(theme.scrim), base) : base));
    return [...scrimmed, ...theme.tones.filter((entry) => entry.aboveScrim).map((entry) => tone(entry.color, entry.alpha, scrimmed[0]))];
  });
  const tile = plain.map((base) => over(parse(theme.colors.tileFill), base));
  return { plain, tile };
}

const TEXT_ON_PLAIN = ["ink", "inkSoft", "inkFaint", "gold"] as const;
const TEXT_ON_TILE = ["ink", "inkSoft", "gold"] as const;
const MINIMUM = 4.5;

describe("card theme registry", () => {
  it("lists classic first and as the default", () => {
    expect(CARD_THEMES[0]).toBe("classic");
    expect(DEFAULT_CARD_THEME).toBe("classic");
    expect([...CARD_THEMES]).toEqual(["classic", "sunset", "night", "starsea", "paper"]);
  });

  it("falls back to classic for anything it does not know", () => {
    for (const value of ["neon", "", null, undefined, 3, "Classic", "plain"]) {
      expect(cardThemeId(value)).toBe("classic");
    }
    for (const id of CARD_THEMES) expect(cardThemeId(id)).toBe(id);
  });

  it("defines colors and a swatch for every theme", () => {
    for (const id of CARD_THEMES) {
      expect(cardTheme(id).id).toBe(id);
      expect(Object.values(cardTheme(id).colors).every((color) => color.length > 0)).toBe(true);
      expect(cardThemeSwatch(id).length).toBeGreaterThan(0);
    }
    expect(cardThemeFill("classic")).toBeNull();
  });

  it("makes paper a light card with dark ink and the others dark cards", () => {
    const paper = luminance(parse(cardTheme("paper").colors.panel));
    expect(paper).toBeGreaterThan(0.5);
    expect(luminance(parse(cardTheme("paper").colors.ink))).toBeLessThan(0.05);
    for (const id of ["classic", "sunset", "night", "starsea"] as const) {
      expect(luminance(parse(cardTheme(id).colors.ink))).toBeGreaterThan(0.9);
    }
  });
});

describe("card theme contrast", () => {
  for (const id of CARD_THEMES) {
    it(`keeps every text style at ${MINIMUM}:1 on the ${id} card`, () => {
      const { plain, tile } = surfaces(id);
      const colors = cardTheme(id).colors;
      for (const name of TEXT_ON_PLAIN) {
        for (const surface of plain) {
          expect(contrast(parse(colors[name]), surface), `${id} ${name}`).toBeGreaterThanOrEqual(MINIMUM);
        }
      }
      if (id === "classic") return;
      for (const name of TEXT_ON_TILE) {
        for (const surface of tile) {
          expect(contrast(parse(colors[name]), surface), `${id} ${name} on a tile`).toBeGreaterThanOrEqual(MINIMUM);
        }
      }
      for (const surface of tile) {
        expect(contrast(parse(colors.inkFaint), surface), `${id} inkFaint on a tile`).toBeGreaterThanOrEqual(MINIMUM);
      }
    });
  }
});
