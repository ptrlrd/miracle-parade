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

interface SyncState {
  user: string;
  saved: PlanetDetails | null;
  dirty?: boolean;
}

let unstored: SyncState | null = null;
let profileChangeLost = false;

function parse(raw: string | null): SyncState | null {
  try {
    const data = JSON.parse(raw ?? "null") as { user?: unknown; saved?: unknown; dirty?: unknown } | null;
    if (!data || typeof data !== "object" || typeof data.user !== "string") return null;
    return {
      user: data.user,
      saved: data.saved ? readDetails(data.saved) : null,
      dirty: Boolean(data.dirty),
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

function keepUnsent(userId: string, unsent: Unsent): void {
  if (isEmpty(unsent)) return;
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
  } catch {
    return;
  }
}

export function savedDetails(): PlanetDetails {
  return read()?.saved ?? EMPTY_DETAILS;
}

export function unsentDetails(): PlanetChanges {
  const sync = read();
  if (!sync || unstored) return {};
  if (sync.saved) return changesBetween(sync.saved, planetPayload());
  return sync.dirty ? changesBetween(null, planetPayload()) : {};
}

function withoutPlayer(changes: PlanetChanges): PlanetChanges {
  const kept = { ...changes };
  delete kept.player;
  return kept;
}

export function takeLostProfileChange(): boolean {
  const lost = profileChangeLost;
  profileChangeLost = false;
  return lost;
}

function noteLostProfileChange(sync: SyncState): void {
  if (sync.saved && unsentDetails().player) profileChangeLost = true;
}

function setAsideUnsent(userId: string): void {
  const changes = withoutPlayer(unsentDetails());
  keepUnsent(userId, {
    found: readFoundPending(),
    stars: readStarsPending(),
    details: hasChanges(changes) ? [changes] : [],
  });
}

export function somethingUnsent(): boolean {
  const owner = planetOwner();
  if (owner === null) return false;
  const marks = [readFoundPending(), readStarsPending()];
  return marks.some((part) => Object.keys(part).length > 0) || hasChanges(unsentDetails()) || hasUnsent(owner);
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
  setAsideUnsent(sync.user);
  forgetMarketIdentity();
  write({ user: sync.user, saved: null });
  if (!clearOwned()) return false;
  write(null);
  return true;
}

export function claimPlanet(userId: string): boolean {
  const sync = read();
  if (sync?.user === userId) {
    if (!sync.saved && !sync.dirty) rememberSaved(userId, planetPayload());
    return true;
  }
  if (sync) {
    const released = releasePlanet();
    takeLostProfileChange();
    if (!released) return false;
  } else {
    keepAddsOnly();
    queueFoundAdds(readFound(), {});
    queueStarMerges(readStars(), {});
  }
  rememberSaved(userId, EMPTY_DETAILS);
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
  if (playerIsEmpty(saved.player) && playerIsEmpty(readPlayer())) return;
  noteLostProfileChange(sync);
  rememberSaved(sync.user, { ...saved, player: EMPTY_PLAYER });
  setPlayer(EMPTY_PLAYER);
}
