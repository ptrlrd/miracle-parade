import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import eng from "@/messages/eng.json";
import type { Furniture } from "@/types/game-data";

vi.mock("@/lib/api", () => ({ listEntities: async () => [], resolveRefs: async () => [] }));
vi.mock("@/lib/data-tables", () => ({ getDataMentions: async () => [] }));
vi.mock("./FactRows", () => ({ FactRows: () => null }));
vi.mock("./LeadLines", () => ({ sayLine: () => null }));
vi.mock("./source-lines", () => ({ exactLead: async () => null }));
vi.mock("./DoughAmount", () => ({ DoughAmount: () => null }));

import { familyTraits, type PieceTerms } from "./piece-table";

const term = (name: string, ...colors: string[]): PieceTerms => ({
  piece: { name: { eng: name }, colors: { value: colors.map((color) => `color:${color}`) } } as unknown as Furniture,
  way: null,
  source: "",
  how: null,
  size: "",
  colors: colors.join(", "),
  materials: [],
});

describe("how the pieces of a family differ", () => {
  it("names the color when every piece has its own", () => {
    expect(familyTraits([term("Pink Plushie", "pink"), term("Blue Plushie", "blue", "pink")], "color")).toEqual(["color"]);
    expect(familyTraits([term("Music Tile: Do", "pink"), term("Music Tile: Re", "purple")], "note")).toEqual(["note", "color"]);
  });

  it("makes no claim when two pieces carry the same tags or one carries none", () => {
    const [dark, light, lavender] = [term("Dark Nightstand", "brown"), term("Light Nightstand", "brown"), term("Lavender Nightstand", "purple")];
    expect(familyTraits([dark, light, lavender], "color")).toEqual([]);
    expect(familyTraits([term("Mint Bed", "green", "brown"), term("Diamond Bed", "brown", "green")], "color")).toEqual([]);
    expect(familyTraits([term("Teak Bridge"), term("Lightwood Bridge", "white")], "color")).toEqual([]);
  });

  it("does not trust the tags of a numbered family or tags that contradict the name", () => {
    expect(familyTraits([term("Game Piece No. 1", "gold", "red"), term("Game Piece No. 2", "gold", "blue")], "number")).toEqual([]);
    expect(familyTraits([term("White Wall Art", "green"), term("Teal Wall Art", "teal")], "color")).toEqual([]);
  });
});

describe("the heading over a family", () => {
  const t = createTranslator({ locale: "eng", messages: eng });
  const title = (count: number, complete: "yes" | "no") => t("detail.family.title", { stem: "Bed", count, complete });

  it("says all only for a complete family", () => {
    expect([title(9, "yes"), title(2, "yes")]).toEqual(["Bed: all 9 compared", "Bed: both compared"]);
    expect([title(9, "no"), title(2, "no")]).toEqual(["Bed: 9 compared", "Bed: 2 compared"]);
    expect(t("detail.family.jump", { count: 9, complete: "no" })).toBe("Compare 9");
    const link = { link: (chunks: string) => chunks };
    expect(t.markup("detail.family.oneOf", { stem: "Bed", count: 9, complete: "yes", ...link })).toBe("It's one of 9 in the Bed family. Compare all 9");
    expect(t.markup("detail.family.oneOf", { stem: "Bed", count: 9, complete: "no", ...link })).toBe("It belongs to the Bed family. Compare 9");
  });
});
