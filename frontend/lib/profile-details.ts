import { LOCALES, type Locale } from "@/i18n/locales";

export const PROFILE_LANGUAGES: readonly Locale[] = LOCALES;
export const LANGUAGES_MAX = 3;
export const LOOKING_FOR = ["trade", "visit", "shop", "water", "quiet", "chat", "collect", "quests", "together"] as const;
export type LookingFor = (typeof LOOKING_FOR)[number];
export const LOOKING_MAX = 4;
export const PLAY_TIMES = ["mornings", "afternoons", "evenings", "nights", "varies"] as const;
export type PlayTime = (typeof PLAY_TIMES)[number];
export const HOME_LEVELS = [1, 2, 3, 4, 5] as const;
export const PLANET_NAME_MAX = 20;
export const GREETING_MAX = 60;
export const NEIGHBORS_MAX = 3;
export const WEARING_MAX = 20;

export function isPlayTime(value: unknown): value is PlayTime {
  return (PLAY_TIMES as readonly unknown[]).includes(value);
}

export interface ProfileSeed {
  name: string;
  server: string;
  planetName: string;
  neighbors: string[];
}

export function profileSeed(
  player: { name: string; server: string; neighbor: string },
  planetName: string,
  nameMax: number,
): ProfileSeed {
  return {
    name: player.name.slice(0, nameMax),
    server: player.server,
    planetName: planetName.trim().slice(0, PLANET_NAME_MAX),
    neighbors: player.neighbor ? [player.neighbor] : [],
  };
}

export function toggled<T>(list: readonly T[], value: T, max: number): T[] {
  if (list.includes(value)) return list.filter((each) => each !== value);
  return list.length >= max ? [...list] : [...list, value];
}

export function withPiece(list: readonly string[], ref: string, max: number): string[] {
  return list.includes(ref) || list.length >= max ? [...list] : [...list, ref];
}

export function savedCharacterPieces(
  picks: Record<string, number>,
  slots: readonly { id: string; bodyLook: boolean }[],
  refOf: (id: number) => string,
  known: (ref: string) => boolean,
): string[] {
  const refs: string[] = [];
  for (const slot of slots) {
    const id = picks[slot.id];
    if (slot.bodyLook || id === undefined) continue;
    const ref = refOf(id);
    if (known(ref)) refs.push(ref);
  }
  return refs.slice(0, WEARING_MAX);
}
