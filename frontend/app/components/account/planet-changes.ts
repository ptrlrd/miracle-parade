import { MAX_CUSTOM, asDaily } from "@/app/components/daily/daily-store";
import { PLANET_NAME_MAX } from "@/app/components/planet/my-planet";
import { readLook, type Look } from "@/lib/character";
import type { PlanetProfile } from "@/lib/editor-api";
import { EMPTY_PLAYER, readPlayerProfile, type PlayerProfile } from "@/lib/player-profile";

export type PlanetDetails = Omit<PlanetProfile, "found" | "stars"> & { player: PlayerProfile };

export interface PlanetChanges {
  name?: string;
  galaxy?: string;
  character?: Look;
  today?: { day: string; done: string[] };
  tasks?: { added: string[]; removed: string[] };
  player?: Partial<PlayerProfile>;
}

export const EMPTY_DETAILS: PlanetDetails = {
  name: "",
  galaxy: "",
  daily: { day: "", done: [], custom: [] },
  player: EMPTY_PLAYER,
};

const PLAYER_FIELDS = Object.keys(EMPTY_PLAYER) as (keyof PlayerProfile)[];

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

export function readDetails(value: unknown): PlanetDetails {
  const saved = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const character = readLook(saved.character);
  return {
    name: text(saved.name).slice(0, PLANET_NAME_MAX),
    galaxy: text(saved.galaxy),
    daily: asDaily(saved.daily),
    ...(character ? { character } : {}),
    player: readPlayerProfile(saved.player),
  };
}

const texts = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

export function readChanges(value: unknown): PlanetChanges {
  const saved = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const details = readDetails({ ...saved, daily: saved.today });
  const changes: PlanetChanges = {};
  if (typeof saved.name === "string") changes.name = details.name;
  if (typeof saved.galaxy === "string") changes.galaxy = details.galaxy;
  if (details.character) changes.character = details.character;
  if (saved.today) changes.today = { day: details.daily.day, done: details.daily.done };
  if (saved.tasks) {
    const { added, removed } = saved.tasks as Record<string, unknown>;
    changes.tasks = { added: texts(added), removed: texts(removed) };
  }
  if (saved.player && typeof saved.player === "object") {
    const fields = PLAYER_FIELDS.filter((field) => field in (saved.player as object));
    changes.player = Object.fromEntries(fields.map((field) => [field, details.player[field]]));
  }
  return changes;
}

export function changesBetween(base: PlanetDetails | null, mine: PlanetDetails): PlanetChanges {
  const changes: PlanetChanges = {};
  if (base?.name !== mine.name) changes.name = mine.name;
  if (base?.galaxy !== mine.galaxy) changes.galaxy = mine.galaxy;
  if (mine.character && !same(base?.character, mine.character)) changes.character = mine.character;
  const today = { day: mine.daily.day, done: mine.daily.done };
  if (!base || !same({ day: base.daily.day, done: base.daily.done }, today)) changes.today = today;
  const known = base?.daily.custom ?? [];
  const added = mine.daily.custom.filter((task) => !known.includes(task));
  const removed = known.filter((task) => !mine.daily.custom.includes(task));
  if (added.length + removed.length > 0) changes.tasks = { added, removed };
  const player = PLAYER_FIELDS.filter((field) => base?.player[field] !== mine.player[field]);
  if (player.length > 0) {
    changes.player = Object.fromEntries(player.map((field) => [field, mine.player[field]]));
  }
  return changes;
}

export function hasChanges(changes: PlanetChanges): boolean {
  return Object.keys(changes).length > 0;
}

export function withChanges(details: PlanetDetails, changes: PlanetChanges): PlanetDetails {
  const { today, tasks } = changes;
  const { daily } = details;
  const current = today && today.day >= daily.day ? today : daily;
  const custom = [...new Set([...daily.custom, ...(tasks?.added ?? [])])].filter(
    (task) => !tasks?.removed.includes(task),
  );
  const character = changes.character ?? details.character;
  return {
    name: changes.name ?? details.name,
    galaxy: changes.galaxy ?? details.galaxy,
    daily: { day: current.day, done: current.done, custom: custom.slice(0, MAX_CUSTOM) },
    ...(character ? { character } : {}),
    player: { ...details.player, ...changes.player },
  };
}
