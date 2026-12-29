import { describe, expect, it } from "vitest";
import eng from "@/messages/eng.json";
import {
  BACKGROUND_GROUPS,
  PICTURES,
  WARDROBE,
  backgroundFor,
  baseOfBackground,
  fillsStage,
  groupPictures,
  isBackground,
  pictureOf,
  placePicture,
  stagePicture,
  thumbPicture,
  type PictureBackground,
} from "./studio-backgrounds";

const PHONE = { width: 390, height: 304 };
const LAPTOP = { width: 631, height: 658 };
const TALL = { width: 631, height: 798 };
const SMALL = ["starlit-sea", "meteor-shower", "star-garland", "pink-tree", "autumn-tree", "garden-gate", "sandy-beach", "night-lake"];

const covers = (picture: PictureBackground, stage: { width: number; height: number }) => {
  const image = picture.fit === "cover" ? { width: 1600, height: 890 } : { width: 512, height: 1024 };
  const placed = placePicture(picture, image, stage);
  const right = Math.max(...placed.spots.map((spot) => spot.x)) + placed.width;
  const bottom = Math.max(...placed.spots.map((spot) => spot.y)) + placed.height;
  return (
    Math.min(...placed.spots.map((spot) => spot.x)) <= 0.001 &&
    Math.min(...placed.spots.map((spot) => spot.y)) <= 0.001 &&
    right >= stage.width - 0.001 &&
    bottom >= stage.height - 0.001
  );
};

describe("the background list", () => {
  it("offers every picture once, in a group, with an English name of its own", () => {
    const names = eng.studio.background.names as Record<string, string>;
    expect(PICTURES).toHaveLength(71);
    expect(new Set(PICTURES.map((picture) => picture.id)).size).toBe(71);
    expect(Object.keys(names).sort()).toEqual([WARDROBE, ...PICTURES.map((picture) => picture.id)].sort());
    expect(new Set(Object.values(names)).size).toBe(72);
    expect(Object.keys(eng.studio.background.groups)).toEqual([...BACKGROUND_GROUPS]);
    expect(groupPictures(PHONE).map((entry) => [entry.group, entry.pictures.length])).toEqual([
      ["soft", 11],
      ["sky", 13],
      ["meadow", 18],
      ["water", 5],
      ["snow", 14],
      ["pattern", 10],
    ]);
  });

  it("points at a stage picture and a thumbnail on this site, so the share picture may read them", () => {
    expect(stagePicture("pink-tree")).toBe("/studio-backgrounds/1/stage/pink-tree.webp");
    expect(thumbPicture("pink-tree")).toBe("/studio-backgrounds/1/thumb/pink-tree.webp");
  });

  it("knows its own names only", () => {
    expect(["wardrobe", "glow", "pink-tree"].every(isBackground)).toBe(true);
    expect(["", "nope", null, 3].some(isBackground)).toBe(false);
  });
});

describe("what goes behind the character", () => {
  it("is the wardrobe for someone who never chose", () => {
    expect(backgroundFor(null, PHONE)).toBe("wardrobe");
    expect(backgroundFor("glow", PHONE)).toBe("glow");
  });

  it("has a color under every picture and none over a plain color", () => {
    expect(baseOfBackground("pink-tree")).toBe("wardrobe");
    expect(baseOfBackground("night")).toBe("night");
    expect(pictureOf("night")).toBeNull();
  });

  it("offers small pictures only where they are not stretched too far", () => {
    expect(PICTURES.filter((picture) => !fillsStage(picture, PHONE))).toEqual([]);
    expect(PICTURES.filter((picture) => !fillsStage(picture, LAPTOP))).toEqual([]);
    expect(PICTURES.filter((picture) => !fillsStage(picture, TALL)).map((picture) => picture.id)).toEqual(SMALL);
    expect(groupPictures(TALL).flatMap((entry) => entry.pictures)).toHaveLength(71 - SMALL.length);
  });

  it("goes back to the wardrobe on a stage the chosen picture cannot fill", () => {
    expect(backgroundFor("pink-tree", LAPTOP)).toBe("pink-tree");
    expect(backgroundFor("pink-tree", TALL)).toBe("wardrobe");
  });
});

describe("placing a picture", () => {
  it.each([PHONE, LAPTOP, TALL, { width: 1000, height: 320 }, { width: 558, height: 582 }])(
    "leaves no gap on a $width x $height stage",
    (stage) => {
      expect(PICTURES.filter((picture) => !covers(picture, stage)).map((picture) => picture.id)).toEqual([]);
    },
  );

  it("keeps the chosen part of the picture in view", () => {
    const image = { width: 200, height: 100 };
    const square = { width: 100, height: 100 };
    const at = (x: number) => placePicture({ id: "a", group: "soft", fit: "cover", at: [x, 0.5] }, image, square).spots[0].x;
    expect([at(0), at(0.5), at(1)].map(Math.abs)).toEqual([0, 50, 100]);
  });

  it("repeats a wallpaper sideways instead of stretching it past its width", () => {
    const wall: PictureBackground = { id: "a", group: "meadow", fit: "wall", at: [0.5, 1], width: 690 };
    const image = { width: 512, height: 1024 };
    expect(placePicture(wall, image, PHONE)).toMatchObject({ width: 390, spots: [{ x: 0 }] });
    const wide = placePicture(wall, image, { width: 1000, height: 320 });
    expect(wide.width).toBe(690);
    expect(wide.spots.map((spot) => spot.x)).toEqual([-535, 155, 845]);
  });
});
