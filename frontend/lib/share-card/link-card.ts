import { dressCharacterByEntityId } from "@/lib/dress-characters";
import type { Entity } from "@/types/game-data";
import { sharePictureUrls } from "@/lib/share-picture";
import { CARD_ART_URL, PAGE_ART, pageArtUrl, type PageArtName } from "./page-art";

export type LinkCardLayout = "home" | "side" | "scene";
export type MarkSide = "left" | "right" | "none";

export interface CardSubject {
  sources: string[];
  placing: "center" | "standing";
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CardBackdrop {
  sources: string[];
  focus: number;
  picky?: boolean;
}

export interface LinkCard {
  layout: LinkCardLayout;
  title: string;
  markSide: MarkSide;
  backdrop: CardBackdrop;
  subjects: CardSubject[];
}

export const BACKDROPS = [
  "wardrobe",
  "kitchen",
  "omnidex",
  "water",
  "night",
  "meadow",
  "room",
  "store",
  "planets",
] as const;
export type BackdropName = (typeof BACKDROPS)[number];

const CENTER = 0.5;
const SOLO = { x: 850, y: 318, size: 580 };
const STANDING = { x: 850, y: 20, width: 660, height: 1000 };
const PORTRAIT = 540;

type Spot = readonly [x: number, y: number, size: number];

const ARRANGEMENTS: readonly (readonly Spot[])[] = [
  [[SOLO.x, SOLO.y, SOLO.size]],
  [[745, 245, 370], [1000, 400, 370]],
  [[730, 205, 320], [1035, 195, 290], [885, 455, 340]],
  [[720, 170, 290], [1030, 170, 290], [735, 465, 290], [1040, 465, 290]],
  [[860, 330, 340], [695, 135, 230], [1050, 155, 260], [690, 505, 230], [1065, 485, 260]],
];

export const MOST_SUBJECTS = ARRANGEMENTS.length;

export function characterUrl(slug: string): string {
  return `${CARD_ART_URL}/characters/${slug}.webp`;
}

export function backdropUrl(name: BackdropName): string {
  return `${CARD_ART_URL}/backdrops/${name}.jpg`;
}

function backdrop(name: BackdropName): CardBackdrop {
  return { sources: [backdropUrl(name)], focus: CENTER };
}

function side(title: string, name: BackdropName, subjects: CardSubject[]): LinkCard {
  return { layout: "side", title, markSide: "right", backdrop: backdrop(name), subjects };
}

export function pageLinkCard(name: PageArtName, title: string): LinkCard {
  const { layout, markSide } = PAGE_ART[name];
  return { layout, title, markSide, backdrop: { sources: [pageArtUrl(name)], focus: CENTER }, subjects: [] };
}

export function sceneLinkCard(
  title: string,
  sources: string[],
  { focus = CENTER, markSide = "right", picky = false }: { focus?: number; markSide?: MarkSide; picky?: boolean } = {},
): LinkCard {
  return {
    layout: "scene",
    title,
    markSide,
    backdrop: { sources, focus, ...(picky ? { picky } : {}) },
    subjects: [],
  };
}

function standing(slug: string): CardSubject {
  return { sources: [characterUrl(slug)], placing: "standing", ...STANDING };
}

export function arranged(icons: readonly (string | undefined)[], solo = SOLO.size): CardSubject[] {
  const pictures = icons.map((icon) => sharePictureUrls(icon)).filter((sources) => sources.length > 0);
  const shown = pictures.slice(0, MOST_SUBJECTS);
  const spots = ARRANGEMENTS[shown.length - 1] ?? [];
  return spots.map(([x, y, size], at) => {
    const box = shown.length === 1 ? solo : size;
    return { sources: shown[at], placing: "center", x, y, width: box, height: box };
  });
}

const KIND_BACKDROP: Partial<Record<Entity["kind"], BackdropName>> = {
  recipe: "kitchen",
  furniture: "room",
  "furniture-set": "room",
  clothing: "wardrobe",
  "outfit-set": "wardrobe",
  neighbor: "meadow",
  crop: "omnidex",
  forage: "omnidex",
  critter: "omnidex",
  currency: "night",
  item: "kitchen",
  shop: "store",
  planetoid: "planets",
};

const KIND_PAGE_ART: Record<Entity["kind"], PageArtName> = {
  neighbor: "npcs",
  critter: "omnidex",
  crop: "omnidex",
  forage: "omnidex",
  furniture: "furniture",
  "furniture-set": "furniture-sets",
  clothing: "clothing",
  "outfit-set": "outfit-sets",
  recipe: "recipes",
  planetoid: "starsea",
  islet: "islets",
  banner: "starsea-call",
  currency: "currencies",
  shop: "shops",
  item: "items",
};

const BANNER_FOCUS = 0.08;
const ISLET_FOCUS = 0.3;
const SET_FOCUS = 0.45;

function sceneSources(entity: Entity): { sources: string[]; focus: number; markSide: MarkSide } | null {
  switch (entity.kind) {
    case "furniture-set":
      return entity.scene
        ? { sources: [entity.scene.full, entity.scene.card], focus: SET_FOCUS, markSide: "right" }
        : null;
    case "islet":
      return entity.icon ? { sources: [entity.icon], focus: ISLET_FOCUS, markSide: "right" } : null;
    case "banner":
      return entity.icon ? { sources: [entity.icon], focus: BANNER_FOCUS, markSide: "left" } : null;
    default:
      return null;
  }
}

export interface EntityPictures {
  pieces?: readonly (string | undefined)[];
  shelf?: readonly (string | undefined)[];
}

function subjectsOf(entity: Entity, { pieces = [], shelf = [] }: EntityPictures): CardSubject[] {
  if (entity.kind === "neighbor") {
    const character = dressCharacterByEntityId(entity.id);
    return character ? [standing(character.slug)] : arranged([entity.icon], PORTRAIT);
  }
  if (entity.kind === "shop") {
    const keeper = entity.keeper ? dressCharacterByEntityId(entity.keeper.id) : null;
    return keeper ? [standing(keeper.slug)] : arranged(shelf);
  }
  if (entity.kind === "furniture-set" || entity.kind === "outfit-set") return arranged(pieces);
  return arranged([entity.icon]);
}

export function entityLinkCard(entity: Entity, title: string, pictures: EntityPictures = {}): LinkCard {
  const scene = sceneSources(entity);
  if (scene) return sceneLinkCard(title, scene.sources, scene);
  const fish = entity.kind === "critter" && entity.category === "fish";
  const name = fish ? "water" : KIND_BACKDROP[entity.kind];
  const subjects = subjectsOf(entity, pictures);
  return name && subjects.length > 0
    ? side(title, name, subjects)
    : pageLinkCard(KIND_PAGE_ART[entity.kind], title);
}

const ISLET_SCENES = [10, 104, 116, 125, 23, 28, 88] as const;
const TOPIC_SCENES: [RegExp, (typeof ISLET_SCENES)[number]][] = [
  [/terraform|planetmaker|gathering/, 88],
  [/winter|snow/, 104],
];

function hashed(text: string): number {
  return [...text].reduce((sum, char) => (sum * 31 + char.codePointAt(0)!) >>> 0, 7);
}

export function topicScene(slug: string, artUrl: string): string {
  const chosen = TOPIC_SCENES.find(([topic]) => topic.test(slug))?.[1] ?? ISLET_SCENES[hashed(slug) % ISLET_SCENES.length];
  return `${artUrl}/islet-${chosen}.webp`;
}

const HEAD_END = /\s*(?:：|:(?=\s))\s*/u;
const QUESTION = /^(.{6,}?[?？])\s*\S/u;
const ASIDE = /\s*[(（][^()（）]*[)）]\s*$/u;
const LEAD_IN = /^[\s\-–—:：]+/u;

function capitalized(text: string): string {
  const [first = "", ...rest] = [...text];
  return first.toLocaleUpperCase() + rest.join("");
}

function withoutGame(text: string, games: readonly string[]): string {
  const game = games.find((name) => text.toLowerCase().startsWith(name.toLowerCase()));
  if (!game) return text;
  const rest = text.slice(game.length);
  const kept = rest.replace(LEAD_IN, "");
  if (!kept || rest === kept || /^\p{Ll}/u.test(kept)) return text;
  return kept;
}

export function headline(title: string, games: readonly string[]): string {
  const [head, ...tail] = title.trim().split(HEAD_END);
  const named = games.some((name) => name.toLowerCase() === head.toLowerCase());
  const lead = named && tail.length > 0 ? capitalized(tail[0]) : withoutGame(head, games);
  const asked = QUESTION.exec(lead)?.[1] ?? lead;
  return asked.replace(ASIDE, "").trim() || title.trim();
}
