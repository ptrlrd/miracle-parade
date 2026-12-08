import { describe, expect, it } from "vitest";
import { applyState, defaultState } from "@/app/components/browse/state";
import type { Banner, BannerStatus, GalleryEntity, SpawnRule } from "@/types/game-data";
import { buildBrowseData, DIRECTORIES, galleryHours, type BrowseContext } from "./browse-config";

function critter(spawn: Partial<SpawnRule>[]): GalleryEntity {
  return {
    kind: "critter",
    spawn: spawn.map((rule) => ({ biomes: [], ...rule })),
  } as unknown as GalleryEntity;
}

describe("gallery hours", () => {
  it("lists the hours of a creature whose every spawn rule is timed", () => {
    expect(galleryHours(critter([{ hours: [[18, 6]] }]))).toEqual([[18, 6]]);
    expect(
      galleryHours(critter([{ hours: [[4, 7]] }, { hours: [[4, 7], [20, 23]] }])),
    ).toEqual([
      [4, 7],
      [20, 23],
    ]);
  });

  it("gives no hours when any spawn rule is open all day", () => {
    expect(galleryHours(critter([{ hours: [[18, 6]] }, {}]))).toBeNull();
    expect(galleryHours(critter([{ hours: [] }]))).toBeNull();
    expect(galleryHours(critter([]))).toBeNull();
  });

  it("gives no hours for crops and forage", () => {
    expect(galleryHours({ kind: "crop" } as unknown as GalleryEntity)).toBeNull();
    expect(galleryHours({ kind: "forage" } as unknown as GalleryEntity)).toBeNull();
  });
});

function banner(slug: string, catalogNo: number, status: BannerStatus): Banner {
  return {
    id: `banner.${slug}`,
    slug,
    kind: "banner",
    catalogNo,
    name: { eng: slug },
    description: { eng: "" },
    visibility: "public",
    currencies: [],
    tables: [],
    featured: [],
    status,
  };
}

describe("Starsea Call list", () => {
  const ctx: BrowseContext = { locale: "eng", t: (key) => key, get: () => undefined, all: [] };
  const { config, items } = buildBrowseData(
    DIRECTORIES["starsea-call"],
    [
      banner("first-past", 1, "past"),
      banner("standing", 2, "permanent"),
      banner("older-current", 3, "current"),
      banner("second-past", 4, "past"),
      banner("newer-current", 5, "current"),
    ],
    ctx,
  );

  it("shows current pools first, then permanent, then past, each in catalog order", () => {
    const listed = applyState(items, defaultState(config), config).items;
    expect(listed.map((item) => item.slug)).toEqual([
      "older-current",
      "newer-current",
      "standing",
      "first-past",
      "second-past",
    ]);
  });

  it("filters on status", () => {
    expect(config.facets.map((facet) => facet.key)).toEqual(["status"]);
    expect(config.facets[0].options.map((option) => option.value)).toEqual([
      "current",
      "permanent",
      "past",
    ]);
  });
});
