export const SHORT_SOURCES = {
  "Glenn's Goods": "glenn",
  "Loomix Mart": "loomix",
  "Limited-Time Purchase at Loomix Mart": "loomix",
  "Starsea Call": "starseaCall",
  "Memo Task Reward": "memo",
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
  return null;
}
