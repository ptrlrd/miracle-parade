import { describe, expect, it } from "vitest";
import { shortSkinSource, skinBanner } from "./skin-source";

const banners = [{ name: { eng: "Galactic Dreamseeker" } }, { name: { eng: "Astral Dreamseeker", deu: "Astraler Traumsucher" } }];

describe("where a skin comes from", () => {
  it("finds the banner that the source names", () => {
    const source = { eng: "Starsea Call: Astral Dreamseeker banner, or 20 Curio Cloth in its exchange" };
    expect(skinBanner(source, banners)?.name.deu).toBe("Astraler Traumsucher");
  });

  it("finds no banner for another source, an unlisted banner or no source", () => {
    expect(skinBanner({ eng: "Omnidex reward for 60 Crops collected" }, banners)).toBeNull();
    expect(skinBanner({ eng: "Starsea Call: Someone Else banner" }, banners)).toBeNull();
    expect(skinBanner(undefined, banners)).toBeNull();
  });

  it("keeps the pass and the stage of a keepsake", () => {
    const source = { eng: "Neighbor Keepsakes: Rebella's Travel Pass, stage 1 (Season of Snowfall)" };
    expect(shortSkinSource(source)).toEqual({ eng: "Rebella's Travel Pass, stage 1" });
    expect(shortSkinSource(undefined)).toEqual({});
  });
});
