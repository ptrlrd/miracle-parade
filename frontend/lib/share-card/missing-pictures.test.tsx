import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CARD_THEMES } from "./card-themes";
import { marketCardModel, withLoadedPhoto, type MarketCardSource } from "./market";
import { MarketCardLayout } from "./market-render";

const LOGO =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAHnOcQAAAAABJRU5ErkJggg==";

const friends = [
  { id: "neighbor.1", name: { eng: "Dorjelang" }, icon: "https://cdn.miracleparade.com/icons/a.webp" },
  { id: "neighbor.2", name: { eng: "Qzmedowlyn" }, icon: "https://cdn.miracleparade.com/icons/b.webp" },
  { id: "neighbor.3", name: { eng: "Xgoodman" }, icon: "https://cdn.miracleparade.com/icons/c.webp" },
];

const base: MarketCardSource = {
  id: "x",
  kind: "passport",
  name: "Tester",
  server: "america",
  starCode: "USA-TESTER",
  savedAt: "2026-12-01T12:00:00Z",
  utcOffset: 0,
  priceChangeHours: [],
  crops: [],
  shop: [],
  friends,
  favorite: friends[0],
};

function drawn(source: MarketCardSource, format: "wide" | "tall", theme: (typeof CARD_THEMES)[number], loaded: string[]) {
  const model = withLoadedPhoto(
    marketCardModel(source, (key) => key, (value) => String(value)),
    () => false,
  );
  const pictures = new Map(loaded.map((url) => [url, LOGO]));
  return {
    model,
    html: renderToStaticMarkup(
      <MarketCardLayout model={model} format={format} logo={LOGO} pictures={pictures} theme={theme} />,
    ),
  };
}

describe("a chosen friend whose picture did not load", () => {
  for (const theme of CARD_THEMES) {
    for (const format of ["wide", "tall"] as const) {
      it(`stays on the ${format} ${theme} card with the name and a letter`, () => {
        const { model, html } = drawn(base, format, theme, ["https://cdn.miracleparade.com/icons/full/a.png"]);
        expect(model.friends.map((friend) => friend.name)).toEqual(["Dorjelang", "Qzmedowlyn", "Xgoodman"]);
        expect(html).toContain("Qzmedowlyn");
        expect(html).toContain("Xgoodman");
        expect(html).toContain(">Q<");
        expect(html).toContain(">X<");
        expect(html).not.toContain(">D<");
      });
    }
  }
});

describe("a favorite whose picture did not load", () => {
  const source: MarketCardSource = {
    ...base,
    friends: [],
    favorite: { id: "neighbor.3", name: { eng: "Xgoodman" }, icon: "https://cdn.miracleparade.com/icons/c.webp" },
  };
  for (const format of ["wide", "tall"] as const) {
    it(`keeps the ${format} passport and draws the name with a letter`, () => {
      const { model, html } = drawn(source, format, "classic", []);
      expect(model.kind).toBe("passport");
      expect(model.favorite?.name).toBe("Xgoodman");
      expect(html).toContain("Xgoodman");
      expect(html).toContain(">X<");
    });
  }

  it("falls back to the minimal card only when nothing is left to show", () => {
    const plain = marketCardModel({ ...base, friends: [], favorite: null, frame: true }, (key) => key, String);
    expect(withLoadedPhoto(plain, () => false).kind).toBe("passport");
    const photoOnly = marketCardModel(
      { ...base, friends: [], favorite: null, frame: false, photo: "https://uploads.miracleparade.com/a.jpg" },
      (key) => key,
      String,
    );
    expect(photoOnly.kind).toBe("passport");
    expect(withLoadedPhoto(photoOnly, () => false).kind).toBe("minimal");
  });
});
