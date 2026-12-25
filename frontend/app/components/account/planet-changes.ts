import {
  MAX_CUSTOM,
  MAX_DONE,
  asDaily,
  daysOf,
  ticksOn,
  withTicks,
  type DailyState,
  type DayTicks,
} from "@/app/components/daily/daily-store";
import { PLANET_NAME_MAX } from "@/app/components/planet/my-planet";
import { readLook, type Look } from "@/lib/character";
import type { DailyChanges, PlanetProfile } from "@/lib/editor-api";
import { EMPTY_PLAYER, readPlayerProfile, type PlayerProfile } from "@/lib/player-profile";

export type PlanetDetails = Omit<PlanetProfile, "found" | "stars"> & { player: PlayerProfile };

interface TickChanges extends DayTicks {
  undone?: string[];
}

export interface PlanetChanges {
  visitor?: true;
  name?: string;
  galaxy?: string;
  character?: Look;
  ticks?: TickChanges[];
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

const GAME_ACCOUNT = ["uid", "server", "starCode"] as const satisfies readonly (keyof PlayerProfile)[];
const OWN_FIELDS = ["name", "neighbor"] as const satisfies readonly (keyof PlayerProfile)[];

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

function readTicks(value: unknown): TickChanges | null {
  const { day, done } = asDaily(value);
  if (!day) return null;
  const undone = texts((value as Record<string, unknown>).undone);
  return { day, done, ...(undone.length > 0 ? { undone } : {}) };
}

export function readChanges(value: unknown): PlanetChanges {
  const saved = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const details = readDetails(saved);
  const changes: PlanetChanges = {};
  if (typeof saved.name === "string") changes.name = details.name;
  if (typeof saved.galaxy === "string") changes.galaxy = details.galaxy;
  if (details.character) changes.character = details.character;
  const ticks = (Array.isArray(saved.ticks) ? saved.ticks : [saved.today]).map(readTicks).filter((each) => each !== null);
  if (ticks.length > 0) changes.ticks = ticks;
  if (saved.tasks) {
    const { added, removed } = saved.tasks as Record<string, unknown>;
    changes.tasks = { added: texts(added), removed: texts(removed) };
  }
  if (saved.player && typeof saved.player === "object") {
    const fields = PLAYER_FIELDS.filter((field) => field in (saved.player as object));
    changes.player = Object.fromEntries(fields.map((field) => [field, details.player[field]]));
  }
  if (saved.visitor === true) changes.visitor = true;
  return changes;
}

export function changesBetween(base: PlanetDetails | null, mine: PlanetDetails): PlanetChanges {
  const changes: PlanetChanges = {};
  if (base?.name !== mine.name) changes.name = mine.name;
  if (base?.galaxy !== mine.galaxy) changes.galaxy = mine.galaxy;
  if (mine.character && !same(base?.character, mine.character)) changes.character = mine.character;
  const ticks = daysOf(mine.daily).flatMap(({ day, done }) => {
    const before = base ? ticksOn(base.daily, day) : [];
    const ticked = done.filter((id) => !before.includes(id));
    const undone = before.filter((id) => !done.includes(id));
    if (!day || ticked.length + undone.length === 0) return [];
    return [{ day, done: ticked, ...(undone.length > 0 ? { undone } : {}) }];
  });
  if (ticks.length > 0) changes.ticks = ticks;
  const known = base?.daily.custom ?? [];
  const added = mine.daily.custom.filter((task) => !known.includes(task));
  const removed = known.filter((task) => !mine.daily.custom.includes(task));
  if (added.length + removed.length > 0) changes.tasks = { added, removed };
  const differs = (field: keyof PlayerProfile) => base?.player[field] !== mine.player[field];
  const player = [...OWN_FIELDS.filter(differs), ...(GAME_ACCOUNT.some(differs) ? GAME_ACCOUNT : [])];
  if (player.length > 0) {
    changes.player = Object.fromEntries(player.map((field) => [field, mine.player[field]]));
  }
  return changes;
}

export function dailyChanges(base: PlanetDetails, mine: PlanetDetails): DailyChanges[] {
  const { ticks = [], tasks } = changesBetween(base, mine);
  return [
    ...[...ticks].reverse().map(({ day, done, undone = [] }) => ({ day, add: done, remove: undone })),
    ...(tasks ? [{ addCustom: tasks.added, removeCustom: tasks.removed }] : []),
  ];
}

export function hasChanges(changes: PlanetChanges): boolean {
  return Object.keys(changes).some((key) => key !== "visitor");
}

export function inParts({ ticks = [], ...rest }: PlanetChanges): PlanetChanges[] {
  const fields = Object.entries(rest).map(([field, value]) => ({ [field]: value }) as PlanetChanges);
  return [...fields, ...ticks.map((each) => ({ ticks: [each] }))];
}

export function visitorChanges(mine: PlanetDetails): PlanetChanges {
  const changes = changesBetween(EMPTY_DETAILS, mine);
  return hasChanges(changes) ? { ...changes, visitor: true } : changes;
}

function ticksWith(daily: DailyState, ticks: TickChanges[]): DailyState {
  return ticks.reduceRight((state, { day, done, undone = [] }) => {
    const kept = ticksOn(state, day).filter((id) => !undone.includes(id));
    return withTicks(state, day, [...new Set([...kept, ...done])].slice(0, MAX_DONE));
  }, daily);
}

function tasksWith(daily: DailyState, tasks: PlanetChanges["tasks"]): string[] {
  return [...new Set([...daily.custom, ...(tasks?.added ?? [])])].filter((task) => !tasks?.removed.includes(task));
}

const hasGameAccount = (player: PlayerProfile): boolean => GAME_ACCOUNT.some((field) => player[field]);

function playerWith(saved: PlayerProfile, { player: changed, visitor }: PlanetChanges): PlayerProfile {
  if (!visitor) return { ...saved, ...changed };
  const typed = { ...EMPTY_PLAYER, ...changed };
  const { uid, server, starCode } = hasGameAccount(saved) ? saved : typed;
  return { name: saved.name || typed.name, neighbor: saved.neighbor || typed.neighbor, uid, server, starCode };
}

export function visitorFillsPlayer(details: PlanetDetails, changes: PlanetChanges): boolean {
  if (!changes.visitor) return false;
  const player = playerWith(details.player, changes);
  return PLAYER_FIELDS.some((field) => player[field] !== details.player[field]);
}

export function withChanges(details: PlanetDetails, changes: PlanetChanges): PlanetDetails {
  const { ticks = [], tasks, visitor } = changes;
  const { daily } = details;
  const pick = (saved: string, changed: string | undefined) =>
    visitor ? saved || (changed ?? "") : (changed ?? saved);
  const character = visitor
    ? (details.character ?? changes.character)
    : (changes.character ?? details.character);
  return {
    name: pick(details.name, changes.name),
    galaxy: pick(details.galaxy, changes.galaxy),
    daily: { ...ticksWith(daily, ticks), custom: tasksWith(daily, tasks).slice(0, MAX_CUSTOM) },
    ...(character ? { character } : {}),
    player: playerWith(details.player, changes),
  };
}

const lookKey = ({ pieces, ...colors }: Look): string =>
  JSON.stringify([Object.entries(pieces).sort(), Object.entries(colors).sort()]);

export function accountOverrules(details: PlanetDetails, changes: PlanetChanges): boolean {
  if (!changes.visitor) return false;
  const differs = (saved: string, typed: string | undefined) => Boolean(saved && typed && saved !== typed);
  const { character, player } = changes;
  const gameAccountDiffers =
    hasGameAccount(details.player) &&
    GAME_ACCOUNT.some((field) => player?.[field] && player[field] !== details.player[field]);
  return (
    gameAccountDiffers ||
    differs(details.name, changes.name) ||
    differs(details.galaxy, changes.galaxy) ||
    Boolean(details.character && character && lookKey(details.character) !== lookKey(character)) ||
    OWN_FIELDS.some((field) => differs(details.player[field], player?.[field])) ||
    tasksWith(details.daily, changes.tasks).length > MAX_CUSTOM
  );
}
