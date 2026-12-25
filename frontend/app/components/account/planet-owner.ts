import { CHARACTER_EVENT, CHARACTER_STORAGE_KEY, setCharacter } from "@/app/components/character/character-store";
import { DAILY_EVENT, DAILY_STORAGE_KEY, writeDaily } from "@/app/components/daily/daily-store";
import {
  FOUND_EVENT,
  FOUND_PENDING_KEY,
  FOUND_STORAGE_KEY,
  asFoundPending,
  forgetFoundPending,
  keepAddsOnly,
  queueFoundAdds,
  readFound,
  readFoundPending,
  replaceFound,
  type FoundPending,
} from "@/app/components/found/found-store";
import {
  STARS_EVENT,
  STARS_PENDING_KEY,
  STARS_STORAGE_KEY,
  asStarsPending,
  forgetStarsPending,
  queueStarMerges,
  readStars,
  readStarsPending,
  replaceStars,
  type StarPending,
} from "@/app/components/found/stars-store";
import {
  PLANET_EVENT,
  PLANET_NAME_KEY,
  PLANET_STORAGE_KEY,
  setMyPlanet,
  setPlanetName,
} from "@/app/components/planet/my-planet";
import { forgetMarketIdentity } from "@/app/components/tools/market-identity";
import { EMPTY_PLAYER, playerIsEmpty } from "@/lib/player-profile";
import {
  EMPTY_DETAILS,
  changesBetween,
  hasChanges,
  readChanges,
  readDetails,
  visitorChanges,
  withChanges,
  type PlanetChanges,
  type PlanetDetails,
} from "./planet-changes";
import { planetPayload } from "./planet-payload";
import { PLAYER_EVENT, PLAYER_STORAGE_KEY, readPlayer, setPlayer } from "./player-store";

export const SYNC_KEY = "mp-sync";
const UNSENT_KEY = "mp-unsent";

const OWNED_KEYS = [
  FOUND_PENDING_KEY,
  STARS_PENDING_KEY,
  FOUND_STORAGE_KEY,
  STARS_STORAGE_KEY,
  PLANET_NAME_KEY,
  PLANET_STORAGE_KEY,
  DAILY_STORAGE_KEY,
  CHARACTER_STORAGE_KEY,
  PLAYER_STORAGE_KEY,
];
const OWNED_EVENTS = [FOUND_EVENT, STARS_EVENT, PLANET_EVENT, DAILY_EVENT, CHARACTER_EVENT, PLAYER_EVENT];

interface Held {
  stored: PlanetDetails;
  wanted: PlanetDetails;
}

interface SyncState {
  user: string;
  saved: PlanetDetails | null;
  dirty?: boolean;
  visitor?: PlanetDetails;
  held?: Held;
}

export type LeftBehind = "changesLost" | "profileLost" | "keptHere";

let unstored: SyncState | null = null;
let leftBehind: LeftBehind[] = [];
let noteClosed = false;

function readHeld(value: unknown): Held | null {
  if (!value || typeof value !== "object") return null;
  const { stored, wanted } = value as Record<string, unknown>;
  return stored && wanted ? { stored: readDetails(stored), wanted: readDetails(wanted) } : null;
}

function parse(raw: string | null): SyncState | null {
  try {
    const data = JSON.parse(raw ?? "null") as Record<keyof SyncState, unknown> | null;
    if (!data || typeof data !== "object" || typeof data.user !== "string") return null;
    const held = readHeld(data.held);
    return {
      user: data.user,
      saved: data.saved ? readDetails(data.saved) : null,
      dirty: Boolean(data.dirty),
      ...(data.visitor ? { visitor: readDetails(data.visitor) } : {}),
      ...(held ? { held } : {}),
    };
  } catch {
    return null;
  }
}

function read(): SyncState | null {
  if (unstored) return unstored;
  try {
    return parse(window.localStorage.getItem(SYNC_KEY));
  } catch {
    return null;
  }
}

function write(next: SyncState | null): void {
  unstored = null;
  try {
    if (next) window.localStorage.setItem(SYNC_KEY, JSON.stringify(next));
    else window.localStorage.removeItem(SYNC_KEY);
  } catch {
    unstored = next;
  }
}

export function planetOwner(): string | null {
  return read()?.user ?? null;
}

export function rememberSaved(userId: string, saved: PlanetDetails): void {
  write({ user: userId, saved });
}

export function currentDetails(): PlanetDetails {
  const held = read()?.held;
  const stored = planetPayload();
  return held ? withChanges(held.wanted, changesBetween(held.stored, stored)) : stored;
}

export function rememberApplied(userId: string, saved: PlanetDetails, wanted: PlanetDetails): void {
  const stored = planetPayload();
  const applied = [changesBetween(wanted, stored), changesBetween(stored, wanted)].every((each) => !hasChanges(each));
  write({ user: userId, saved, ...(applied ? {} : { held: { stored, wanted } }) });
}

export interface Unsent {
  found: FoundPending;
  stars: StarPending;
  details: PlanetChanges[];
}

const unsentKey = (userId: string) => `${UNSENT_KEY}:${userId}`;

export function readUnsent(userId: string): Unsent {
  let data: Record<string, unknown> = {};
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(unsentKey(userId)) ?? "null");
    if (stored && typeof stored === "object") data = stored as Record<string, unknown>;
  } catch {
    data = {};
  }
  return {
    found: asFoundPending(data.found),
    stars: asStarsPending(data.stars),
    details: Array.isArray(data.details) ? data.details.map(readChanges).filter(hasChanges) : [],
  };
}

function isEmpty(unsent: Unsent): boolean {
  return [unsent.found, unsent.stars, unsent.details].every((part) => Object.keys(part).length === 0);
}

function hasUnsent(userId: string): boolean {
  return !isEmpty(readUnsent(userId));
}

export function dropUnsent(userId: string): void {
  try {
    window.localStorage.removeItem(unsentKey(userId));
  } catch {
    return;
  }
}

function keepUnsent(userId: string, unsent: Unsent): boolean {
  const before = readUnsent(userId);
  try {
    window.localStorage.setItem(
      unsentKey(userId),
      JSON.stringify({
        found: { ...before.found, ...unsent.found },
        stars: { ...before.stars, ...unsent.stars },
        details: [...before.details, ...unsent.details],
      }),
    );
    return true;
  } catch {
    return false;
  }
}

export function savedDetails(): PlanetDetails {
  return read()?.saved ?? EMPTY_DETAILS;
}

export function unsentDetails(): PlanetChanges {
  const sync = read();
  if (!sync || unstored) return {};
  if (sync.saved) return changesBetween(sync.saved, currentDetails());
  return sync.dirty ? changesBetween(null, planetPayload()) : {};
}

export function unsentInOrder(): PlanetChanges[] {
  const visitor = read()?.visitor;
  const changes = visitor
    ? [visitorChanges(visitor), changesBetween(visitor, planetPayload())]
    : [unsentDetails()];
  return changes.filter(hasChanges);
}

function withoutPlayer(changes: PlanetChanges): PlanetChanges {
  const kept = { ...changes };
  delete kept.player;
  return kept;
}

export function takeLeftBehind(): LeftBehind[] {
  const left = leftBehind;
  leftBehind = [];
  return left;
}

function noteLostProfileChange(sync: SyncState): void {
  if (sync.saved && unsentInOrder().some((changes) => changes.player)) leftBehind.push("profileLost");
}

function unsentToKeep(): Unsent {
  return {
    found: readFoundPending(),
    stars: readStarsPending(),
    details: unsentInOrder().map(withoutPlayer).filter(hasChanges),
  };
}

export function signedOutNoteOpen(): boolean {
  return !noteClosed && somethingUnsent();
}

export function closeSignedOutNote(): void {
  noteClosed = true;
}

export function somethingUnsent(): boolean {
  const owner = planetOwner();
  if (owner === null) return false;
  const marks = [readFoundPending(), readStarsPending()];
  return marks.some((part) => Object.keys(part).length > 0) || unsentInOrder().length > 0 || hasUnsent(owner);
}

function clearOwned(): boolean {
  forgetFoundPending();
  forgetStarsPending();
  replaceFound({});
  replaceStars({});
  setPlanetName("");
  setMyPlanet("");
  writeDaily(EMPTY_DETAILS.daily);
  setCharacter(null);
  setPlayer(EMPTY_PLAYER);
  try {
    for (const key of OWNED_KEYS) window.localStorage.removeItem(key);
    return OWNED_KEYS.every((key) => window.localStorage.getItem(key) === null);
  } catch {
    return false;
  } finally {
    for (const event of OWNED_EVENTS) window.dispatchEvent(new Event(event));
  }
}

export function releasePlanet(): boolean {
  const sync = read();
  if (!sync) return true;
  noteLostProfileChange(sync);
  const unsent = unsentToKeep();
  let kept = isEmpty(unsent) || keepUnsent(sync.user, unsent);
  forgetMarketIdentity();
  write({ user: sync.user, saved: null });
  const cleared = clearOwned();
  kept ||= keepUnsent(sync.user, unsent);
  if (!kept) leftBehind.unshift("changesLost");
  else if (hasUnsent(sync.user)) leftBehind.push("keptHere");
  if (!cleared) return false;
  write(null);
  return true;
}

export function claimPlanet(userId: string): boolean {
  noteClosed = false;
  const sync = read();
  if (sync?.user === userId) {
    if (!sync.saved && !sync.dirty) rememberSaved(userId, planetPayload());
    return true;
  }
  if (sync) {
    const released = releasePlanet();
    takeLeftBehind();
    if (!released) return false;
    rememberSaved(userId, EMPTY_DETAILS);
    return true;
  }
  keepAddsOnly();
  queueFoundAdds(readFound(), {});
  queueStarMerges(readStars(), {});
  write({ user: userId, saved: EMPTY_DETAILS, visitor: planetPayload() });
  return true;
}

export function hidePlayerDetails(): void {
  const sync = read();
  if (!sync) return;
  forgetMarketIdentity();
  if (!sync.saved && sync.dirty) {
    releasePlanet();
    return;
  }
  const saved = sync.saved ?? planetPayload();
  if ([saved.player, readPlayer(), currentDetails().player].every(playerIsEmpty)) return;
  noteLostProfileChange(sync);
  write({
    ...sync,
    saved: { ...saved, player: EMPTY_PLAYER },
    ...(sync.visitor ? { visitor: { ...sync.visitor, player: EMPTY_PLAYER } } : {}),
    ...(sync.held
      ? {
          held: {
            stored: { ...sync.held.stored, player: EMPTY_PLAYER },
            wanted: { ...sync.held.wanted, player: EMPTY_PLAYER },
          },
        }
      : {}),
  });
  setPlayer(EMPTY_PLAYER);
}
