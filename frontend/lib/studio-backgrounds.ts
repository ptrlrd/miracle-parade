import type { CSSProperties } from "react";
import { STUDIO_BACKGROUNDS_URL } from "@/lib/site";

export const WARDROBE = "wardrobe";
export const PLAIN_BACKGROUNDS = ["glow", "meadow", "night", "paper"] as const;
export type PlainBackground = (typeof PLAIN_BACKGROUNDS)[number];

export const BACKGROUND_GROUPS = ["soft", "sky", "meadow", "water", "snow", "pattern"] as const;
export type BackgroundGroup = (typeof BACKGROUND_GROUPS)[number];

export const MAX_ENLARGE = 1.8;

export interface Size {
  width: number;
  height: number;
}

export interface PictureBackground {
  id: string;
  group: BackgroundGroup | null;
  fit: "cover" | "tile" | "wall";
  at?: readonly [number, number];
  width?: number;
  fills?: readonly [number, number];
}

export const PICTURES = [
  { id: "cream-mist", group: "soft", fit: "cover", at: [0.5, 0] },
  { id: "teal-mist", group: "soft", fit: "cover", at: [0.5, 0] },
  { id: "lilac-mist", group: "soft", fit: "cover", at: [0.5, 0] },
  { id: "golden-mist", group: "soft", fit: "cover", at: [0.5, 0] },
  { id: "pastel-shimmer", group: "soft", fit: "cover", at: [0.5, 0.7] },
  { id: "dawn-glow", group: "soft", fit: "cover", at: [0.6, 1] },
  { id: "spring-green", group: "soft", fit: "cover", at: [0.5, 1] },
  { id: "soft-green", group: "soft", fit: "cover", at: [0.5, 1] },
  { id: "window-light", group: "soft", fit: "cover", at: [1, 0.5] },
  { id: "deep-blue", group: "soft", fit: "cover", at: [0.8, 0.2] },
  { id: "blue-swirl", group: "soft", fit: "cover", at: [0.3, 0.6] },
  { id: "river-of-stars", group: "sky", fit: "cover", at: [0.75, 0.7] },
  { id: "sprout-hourglass", group: "sky", fit: "cover", at: [0.72, 1] },
  { id: "starlit-sea", group: "sky", fit: "cover", at: [0.85, 0.5], fills: [1094, 400] },
  { id: "shooting-stars", group: "sky", fit: "cover", at: [0.55, 1] },
  { id: "midnight-glow", group: "sky", fit: "cover", at: [0.5, 1] },
  { id: "dusk-planets", group: "sky", fit: "cover", at: [0.35, 0.4] },
  { id: "floating-planets", group: "sky", fit: "cover", at: [0.65, 0.6] },
  { id: "stardust", group: "sky", fit: "cover", at: [0.8, 0.6] },
  { id: "purple-nebula", group: "sky", fit: "tile", width: 512 },
  { id: "blue-nebula", group: "sky", fit: "tile", width: 512 },
  { id: "comet-hills", group: "sky", fit: "cover", at: [0.2, 0.6] },
  { id: "meteor-shower", group: "sky", fit: "cover", at: [0.5, 1], fills: [685, 373] },
  { id: "star-garland", group: "sky", fit: "cover", at: [0.4, 0.4], fills: [716, 400] },
  { id: "rainbow-meadow", group: "meadow", fit: "cover", at: [0.45, 1] },
  { id: "rainy-meadow", group: "meadow", fit: "cover", at: [0.45, 1] },
  { id: "night-valley", group: "meadow", fit: "cover", at: [0.2, 0.95] },
  { id: "moon-meadow", group: "meadow", fit: "cover", at: [0.6, 0.85] },
  { id: "falling-lights", group: "meadow", fit: "cover", at: [0.2, 0.95] },
  { id: "pink-tree", group: "meadow", fit: "cover", at: [0, 1], fills: [684, 373] },
  { id: "autumn-tree", group: "meadow", fit: "cover", at: [0.9, 1], fills: [685, 372] },
  { id: "sunny-cliffs", group: "meadow", fit: "cover", at: [0.7, 0.8] },
  { id: "garden-gate", group: "meadow", fit: "cover", at: [0.4, 0.7], fills: [716, 400] },
  { id: "wheat-terraces", group: "meadow", fit: "cover", at: [0.6, 0.8] },
  { id: "garden-path", group: "meadow", fit: "cover", at: [0.5, 0.9] },
  { id: "breezy-woods", group: "meadow", fit: "wall", at: [0.5, 0.95], width: 690 },
  { id: "puffy-meadow", group: "meadow", fit: "wall", at: [0.5, 1], width: 690 },
  { id: "wheat-at-sundown", group: "meadow", fit: "wall", at: [0.5, 0.9], width: 690 },
  { id: "savanna-sunset", group: "meadow", fit: "wall", at: [0.5, 0.95], width: 690 },
  { id: "peach-grove", group: "meadow", fit: "wall", at: [0.5, 0.45], width: 690 },
  { id: "cloud-bunny", group: "meadow", fit: "wall", at: [0.5, 0.4], width: 512 },
  { id: "forest-glow", group: "meadow", fit: "wall", at: [0.5, 0.9], width: 690 },
  { id: "sandy-beach", group: "water", fit: "cover", at: [0.2, 0.7], fills: [684, 372] },
  { id: "night-lake", group: "water", fit: "cover", at: [0.5, 0.8], fills: [716, 400] },
  { id: "orchard-beach", group: "water", fit: "cover", at: [0.45, 0.8] },
  { id: "quiet-shore", group: "water", fit: "cover", at: [0.75, 0.9] },
  { id: "night-beach", group: "water", fit: "cover", at: [0.6, 0.8] },
  { id: "winter-shore", group: "snow", fit: "cover", at: [0.5, 1] },
  { id: "winter-sky", group: "snow", fit: "cover", at: [0.3, 0.9] },
  { id: "midnight-snow", group: "snow", fit: "cover", at: [0.8, 0.6] },
  { id: "snowy-island", group: "snow", fit: "cover", at: [0.5, 0.9] },
  { id: "snowy-haze", group: "snow", fit: "cover", at: [0.5, 0.9] },
  { id: "frosty-blur", group: "snow", fit: "cover", at: [0.4, 0.9] },
  { id: "snowy-garden", group: "snow", fit: "cover", at: [0.7, 0.8] },
  { id: "snowy-beach", group: "snow", fit: "cover", at: [0.7, 0.8] },
  { id: "snowy-courtyard", group: "snow", fit: "cover", at: [0.2, 0.7] },
  { id: "snowy-canyon", group: "snow", fit: "cover", at: [0.75, 1] },
  { id: "snowy-pines", group: "snow", fit: "cover", at: [0.5, 0.9] },
  { id: "snowy-pond", group: "snow", fit: "cover", at: [0.65, 0.9] },
  { id: "snowflake-night", group: "snow", fit: "wall", at: [0.5, 1], width: 690 },
  { id: "ice-cave", group: "snow", fit: "wall", at: [0.5, 0.7], width: 690 },
  { id: "lime-splash", group: "pattern", fit: "cover", at: [0.55, 0.7] },
  { id: "green-stage", group: "pattern", fit: "cover", at: [0.85, 1] },
  { id: "pink-hearts", group: "pattern", fit: "wall", at: [0.5, 0.5], width: 420 },
  { id: "lilac-lace", group: "pattern", fit: "wall", at: [0.5, 0.5], width: 420 },
  { id: "stars-and-dots", group: "pattern", fit: "tile", width: 380 },
  { id: "big-stars", group: "pattern", fit: "tile", width: 380 },
  { id: "little-leaves", group: "pattern", fit: "tile", width: 380 },
  { id: "purple-faces", group: "pattern", fit: "tile", width: 380 },
  { id: "wooden-boards", group: "pattern", fit: "cover", at: [0.5, 0.5] },
  { id: "orange-tiles", group: "pattern", fit: "cover", at: [0.15, 0.8] },
] as const satisfies readonly PictureBackground[];

export type PictureId = (typeof PICTURES)[number]["id"];
export type BackgroundId = typeof WARDROBE | PlainBackground | PictureId;

const WARDROBE_PICTURE: PictureBackground = { id: WARDROBE, group: null, fit: "cover" };
const BY_ID = new Map<string, PictureBackground>(
  [WARDROBE_PICTURE, ...PICTURES].map((picture): [string, PictureBackground] => [picture.id, picture]),
);

export function isPlain(id: string): id is PlainBackground {
  return (PLAIN_BACKGROUNDS as readonly string[]).includes(id);
}

export function isBackground(id: unknown): id is BackgroundId {
  return typeof id === "string" && (isPlain(id) || BY_ID.has(id));
}

export function pictureOf(id: BackgroundId): PictureBackground | null {
  return BY_ID.get(id) ?? null;
}

export function baseOfBackground(id: BackgroundId | null): PlainBackground | typeof WARDROBE {
  return id !== null && isPlain(id) ? id : WARDROBE;
}

export function fillsStage(picture: PictureBackground, stage: Size | null): boolean {
  if (!picture.fills || !stage) return true;
  const [width, height] = picture.fills;
  return Math.max(stage.width / width, stage.height / height) <= MAX_ENLARGE;
}

export function backgroundFor(chosen: BackgroundId | null, stage: Size | null): BackgroundId {
  if (chosen === null) return WARDROBE;
  const picture = pictureOf(chosen);
  return picture && !fillsStage(picture, stage) ? WARDROBE : chosen;
}

export function groupPictures(
  stage: Size | null,
): { group: BackgroundGroup; pictures: (PictureBackground & { id: PictureId })[] }[] {
  return BACKGROUND_GROUPS.map((group) => ({
    group,
    pictures: PICTURES.filter((picture) => picture.group === group && fillsStage(picture, stage)),
  })).filter((entry) => entry.pictures.length > 0);
}

export function stagePicture(id: string): string {
  return `${STUDIO_BACKGROUNDS_URL}/stage/${id}.webp`;
}

export function thumbPicture(id: string): string {
  return `${STUDIO_BACKGROUNDS_URL}/thumb/${id}.webp`;
}

export function pictureStyle(picture: PictureBackground): CSSProperties {
  const [x, y] = picture.at ?? [0.5, 0.5];
  return {
    backgroundImage: `url("${stagePicture(picture.id)}")`,
    backgroundPosition: `${x * 100}% ${y * 100}%`,
    backgroundRepeat: picture.fit === "cover" ? "no-repeat" : "repeat",
    backgroundSize:
      picture.fit === "cover"
        ? "cover"
        : picture.fit === "wall"
          ? `min(100%, ${picture.width}px) auto`
          : `${picture.width}px auto`,
  };
}

export interface PlacedPicture extends Size {
  spots: { x: number; y: number }[];
}

function starts(first: number, step: number, end: number): number[] {
  let at = first;
  while (at > 0) at -= step;
  const found: number[] = [];
  for (; at < end; at += step) found.push(at);
  return found;
}

export function placePicture(picture: PictureBackground, image: Size, stage: Size): PlacedPicture {
  const [x, y] = picture.at ?? [0.5, 0.5];
  const wide = picture.width ?? image.width;
  const scale =
    picture.fit === "cover"
      ? Math.max(stage.width / image.width, stage.height / image.height)
      : (picture.fit === "wall" ? Math.min(stage.width, wide) : wide) / image.width;
  const width = image.width * scale;
  const height = image.height * scale;
  const left = (stage.width - width) * x;
  const top = (stage.height - height) * y;
  if (picture.fit === "cover") return { width, height, spots: [{ x: left, y: top }] };
  return {
    width,
    height,
    spots: starts(top, height, stage.height).flatMap((spotY) =>
      starts(left, width, stage.width).map((spotX) => ({ x: spotX, y: spotY })),
    ),
  };
}
