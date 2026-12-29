export const SHORT_SOURCES = {
  "Glenn's Goods": "glenn",
  "Loomix Mart": "loomix",
  "Limited-Time Purchase at Loomix Mart": "loomix",
  "Starsea Call": "starseaCall",
  "Memo Task Reward": "memo",
  "At the beginning of the game": "memo",
  "From the Memo about painting your first path": "memo",
  "Neighbor Bond Quest Reward": "bondQuest",
  "Neighbor Keepsakes": "keepsakes",
  "Omnidex Reward": "omnidex",
  "Redeemed at Giftarium": "giftarium",
  "Redeemed at Galactic Bazaar": "bazaar",
  "Neighbor Minigames on Islets": "minigames",
  "Hexia Starsea Voyage Surprise Chest": "hexiaChest",
  "Taffeh Starsea Voyage Surprise Chest": "taffehChest",
  "Season of Snowfall Starsea Voyage Surprise Chest": "snowfallChest",
  "Friendship Surprise Box": "friendshipBox",
  "Civilla's Prize Wheel": "prizeWheel",
  "Starry Balloon Box": "balloonBox",
  "Neighbor Event Reward": "neighborEvent",
  "Birthday Event Reward": "birthdayEvent",
  "Exchanging Mirabell for a Wonder Keepsake": "mirabell",
  "Dig up with shovel": "dig",
} as const;

const NAMED_SOURCES = [
  { pattern: /^(.+)'s Special Activity$/, key: "activity" },
  { pattern: /^Gift from (.+)$/, key: "gift" },
] as const;

const SOURCE_FAMILIES = [
  { pattern: /^Starsea Call:/, key: "starseaCall" },
  { pattern: /^Neighbor Keepsakes:/, key: "keepsakes" },
  { pattern: /^Omnidex reward\b/i, key: "omnidex" },
] as const;
const SEVERAL_SOURCES = /\s*[;；]\s*/;
const TRAILING_NOTE = /\s*[(（][^()（）]*[)）]\s*$/;

export function firstSource(label: string): string {
  return label.split(SEVERAL_SOURCES)[0].replace(TRAILING_NOTE, "").trim();
}

export type ShortSource =
  | { key: (typeof SHORT_SOURCES)[keyof typeof SHORT_SOURCES] }
  | { key: (typeof NAMED_SOURCES)[number]["key"]; neighbor: string };

export function shortSource(english: string | undefined): ShortSource | null {
  const label = english?.trim() ?? "";
  if (label in SHORT_SOURCES) return { key: SHORT_SOURCES[label as keyof typeof SHORT_SOURCES] };
  for (const { pattern, key } of NAMED_SOURCES) {
    const neighbor = pattern.exec(label)?.[1];
    if (neighbor) return { key, neighbor };
  }
  const family = SOURCE_FAMILIES.find(({ pattern }) => pattern.test(label));
  return family ? { key: family.key } : null;
}

const SOURCE_PAGES: Partial<Record<ShortSource["key"], string>> = {
  starseaCall: "/starsea-call",
  hexiaChest: "/starsea#hexia-h83",
  taffehChest: "/starsea#taffeh-t31",
  snowfallChest: "/starsea#season-of-snowfall-h84",
};
const BEAT_BOOGIE = /\bBeat Boogie\b/;

export function sourceHref(english: string): string | null {
  const short = shortSource(english);
  return (short && SOURCE_PAGES[short.key]) ?? (BEAT_BOOGIE.test(english) ? "/beat-boogie" : null);
}
