import { entityHref } from "@/lib/entity-links";
import { ASSETS_URL } from "@/lib/site";
import { ENTITY_KINDS, type EntityKind } from "@/types/game-data";

export interface IconEntry {
  id: string;
  group: string;
  name: string;
  url: string;
  full?: string;
  page?: { kind: EntityKind; slug: string };
}

export interface IconTile {
  id: string;
  name: string;
  url: string;
  image: string;
  href: string | null;
}

export const INTERFACE_GROUP = "ui";

export type IconKind = EntityKind | typeof INTERFACE_GROUP;

export const ICON_KINDS: readonly IconKind[] = [
  ...ENTITY_KINDS.filter((kind) => kind !== "banner"),
  INTERFACE_GROUP,
];

export function shownInGroup(entry: IconEntry): boolean {
  return Boolean(entry.page) || entry.group === INTERFACE_GROUP;
}

export function iconTile(entry: IconEntry): IconTile {
  return {
    id: entry.id,
    name: entry.name,
    url: entry.url,
    image: entry.full ?? entry.url,
    href: entry.page?.slug ? entityHref(entry.page) : null,
  };
}

export function iconGroups(
  entries: readonly IconEntry[],
): { kind: IconKind; tiles: IconTile[] }[] {
  return ICON_KINDS.map((kind) => ({
    kind,
    tiles: entries
      .filter((entry) => entry.group === kind && shownInGroup(entry))
      .map(iconTile),
  })).filter((group) => group.tiles.length > 0);
}

export type EmojiGroup = "yellow" | "neighbors" | "reactions";

export interface EmojiTile {
  group: EmojiGroup;
  file: string;
  label: string;
  thumb: string;
  full: string;
  download: string;
}

const YELLOW_LABELS: Record<string, string> = {
  celebrate: "",
  clap: "",
  cool: "",
  cry: "",
  cute: "",
  dance: "",
  flower: "",
  hand: "",
  hi: "",
  hug: "",
  laugh: "",
  love: "",
  moon: "",
  pray: "",
  puzzled: "",
  redhot: "Red hot",
  sad: "",
  shy: "",
  smile: "",
  stunned: "",
  sun: "",
  surprised: "",
  think: "",
  thumb: "Thumbs up",
  upset: "",
};

export const NEIGHBOR_STICKER_COUNT = 17;

const REACTION_LABELS: Record<string, string> = {
  afraid: "",
  amazing: "",
  angry: "",
  applause: "",
  awkward: "",
  baduanjin: "",
  beggingpose: "Please",
  bianshen: "Transform",
  bieh: "Peace sign",
  bieh2: "Peace sign (cat)",
  bow: "",
  confettitoss: "Confetti toss",
  coolpose: "Play cool",
  cry: "",
  cuppingsnow: "Cupping snow",
  cutepose: "Cute pose",
  dance: "",
  dancehug: "Dance hug",
  dancetogether: "Duo dance",
  fairywand: "Fairy wand",
  fighting: "",
  finger: "",
  fingerguessingpaper: "Paper",
  fingerguessingrock: "Rock",
  fingerguessingscissors: "Scissors",
  friendfollowlnvite: "Invite to follow",
  friendhug: "Friend hug",
  gift: "",
  groupgreeting: "Group greeting",
  guanxing: "Stargazing",
  handspin: "Hand spin",
  hapeinuo: "Go ahead",
  happy: "",
  hearthands: "Hand heart",
  hi: "",
  hiloudly: "Loud hi",
  jixiangwu: "Mascot",
  kowtow: "Bow down",
  kudos: "",
  laugh: "",
  liangchi: "Crane stance",
  littleangry: "A little angry",
  littleshy: "A little shy",
  love: "",
  music: "",
  naleina: "Nerina's song",
  nervous: "",
  nods: "Nod",
  nosetap: "Nose boop",
  ouendan: "Glowstick cheer",
  phone: "",
  point: "",
  pose: "",
  princesscarry: "Bridal carry",
  proud: "",
  qrcode: "QR code",
  rebeier: "Rawr",
  sad: "",
  safeili: "Cheer on",
  sayhi3: "Say hi",
  scare: "",
  selftimer: "Self-timer",
  selftimer02: "Self-timer 2",
  sendflowers: "Send flowers",
  shakehand: "Handshake",
  shakehead: "Shake head",
  share: "",
  shutoufa: "Brush hair",
  shy: "",
  sigh: "",
  singing: "",
  sit: "",
  sitlean: "Sit side by side",
  sleep: "",
  smile: "",
  tantrum: "",
  thinking: "",
  together1: "Together 1",
  together2: "Together 2",
  train: "Onwards, Tender Train!",
  twisthead: "Head tilt",
  welcomel: "Welcome (left)",
  welcomer: "Welcome (right)",
  whatever: "",
  wideeyed: "Wide-eyed",
  yeah: "",
  yell: "",
  yongchun: "Wing Chun",
  zuoyi: "Cupped-hand salute",
};

const DOWNLOAD_PREFIX: Record<EmojiGroup, string> = {
  yellow: "petit-planet-chat-emoji",
  neighbors: "petit-planet-sticker",
  reactions: "petit-planet-reaction",
};

export function humanize(file: string): string {
  const words = file.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function slugLabel(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function emojiTile(
  group: EmojiGroup,
  file: string,
  label: string,
): EmojiTile {
  const base = `${ASSETS_URL}/chat-emojis/${group}/${encodeURIComponent(file)}`;
  return {
    group,
    file,
    label,
    thumb: `${base}.webp`,
    full: `${base}.png`,
    download: `${DOWNLOAD_PREFIX[group]}-${group === "neighbors" ? file : slugLabel(label)}.png`,
  };
}

function labelled(
  labels: Record<string, string>,
  group: EmojiGroup,
): EmojiTile[] {
  return Object.entries(labels).map(([file, label]) =>
    emojiTile(group, file, label || humanize(file)),
  );
}

export const YELLOW_EMOJIS: readonly EmojiTile[] = labelled(
  YELLOW_LABELS,
  "yellow",
);

export function neighborStickers(
  name: (number: number) => string,
): EmojiTile[] {
  return Array.from({ length: NEIGHBOR_STICKER_COUNT }, (_, at) =>
    emojiTile("neighbors", String(at + 1).padStart(3, "0"), name(at + 1)),
  );
}

export const REACTIONS: readonly EmojiTile[] = labelled(
  REACTION_LABELS,
  "reactions",
);
