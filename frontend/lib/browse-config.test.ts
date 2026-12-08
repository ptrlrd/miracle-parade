import { describe, expect, it } from "vitest";
import type { GalleryEntity, SpawnRule } from "@/types/game-data";
import { galleryHours } from "./browse-config";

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
