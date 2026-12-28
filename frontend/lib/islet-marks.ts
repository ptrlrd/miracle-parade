import { ApiError } from "@/lib/editor-api";
import type { IsletMarker, IsletSpot, SpotType } from "@/types/game-data";

export const NEAR_UNITS = 2;
const STORE_KEY = "mp-islet-marks";
const DEFAULT_WAIT_S = 10;
const ID_DIGITS = 10;
const CHANGES_NOTHING = "The edit changes nothing.";
const FULL = /^This map is full/;

export interface MarkChange {
  key: string;
  islet: string;
  id: string;
  type: SpotType;
  marker: IsletMarker | null;
  before: IsletSpot | null;
}

export type Trouble = "failed" | "signedOut" | "notEditor" | "slow" | "full";

export interface MarkState {
  waiting: readonly MarkChange[];
  trouble: Trouble | null;
  stored: boolean;
}

export interface MarkLink {
  send: (change: MarkChange) => Promise<string>;
  findSaved: (change: MarkChange) => Promise<string | null>;
  recheck: () => Promise<"editor" | "member" | "signedOut" | "unknown">;
  wait: (seconds: number) => Promise<void>;
}

export interface MarkStore {
  read: () => string | null;
  write: (text: string | null) => void;
}

export function newSpotId(random: (bytes: Uint8Array<ArrayBuffer>) => Uint8Array = (bytes) => crypto.getRandomValues(bytes)): string {
  const bytes = random(new Uint8Array(ID_DIGITS / 2));
  return `m${[...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

export function markerOf(spot: IsletMarker): IsletMarker {
  const { type, x, z, sure, note, tiers, seenOn, spoiler } = spot;
  const written = Object.fromEntries(Object.entries(note ?? {}).filter(([, text]) => text));
  return {
    type,
    x,
    z,
    sure,
    ...(Object.keys(written).length > 0 ? { note: written as IsletMarker["note"] } : {}),
    ...(tiers?.length ? { tiers: [...tiers].sort() } : {}),
    ...(seenOn ? { seenOn } : {}),
    ...(spoiler === undefined ? {} : { spoiler }),
  };
}

export function sameMark(a: IsletMarker, b: IsletMarker): boolean {
  const flat = (spot: IsletMarker) => {
    const { note, ...rest } = markerOf(spot);
    return JSON.stringify([{ ...rest, spoiler: spot.spoiler === true }, Object.entries(note ?? {}).sort()]);
  };
  return flat(a) === flat(b);
}

export function withMark(
  spots: readonly IsletSpot[],
  id: string,
  marker: IsletMarker | IsletSpot | null,
): IsletSpot[] {
  const own = spots.find((spot) => spot.id === id);
  const rest = spots.filter((spot) => spot.id !== id);
  if (!marker) return rest;
  const picture = own?.picture && !("picture" in marker) ? { picture: own.picture } : {};
  return [...rest, { ...picture, ...marker, id }].sort((a, b) => (a.id < b.id ? -1 : 1));
}

export function withWaiting(spots: readonly IsletSpot[], islet: string, waiting: readonly MarkChange[]): IsletSpot[] {
  return waiting
    .filter((change) => change.islet === islet)
    .reduce<IsletSpot[]>((all, change) => withMark(all, change.id, change.marker), [...spots]);
}

export function hasNear(spots: readonly IsletSpot[], id: string, marker: Pick<IsletMarker, "type" | "x" | "z">): boolean {
  return spots.some(
    (spot) =>
      spot.id !== id && spot.type === marker.type && Math.hypot(spot.x - marker.x, spot.z - marker.z) <= NEAR_UNITS,
  );
}

function isChange(value: unknown): value is MarkChange {
  const change = value as Partial<MarkChange> | null;
  return (
    typeof change === "object" &&
    change !== null &&
    [change.key, change.islet, change.id, change.type].every((part) => typeof part === "string") &&
    (change.marker === null || typeof change.marker === "object")
  );
}

function readStored(store: MarkStore): MarkChange[] {
  try {
    const data: unknown = JSON.parse(store.read() ?? "[]");
    return Array.isArray(data) ? data.filter(isChange) : [];
  } catch {
    return [];
  }
}

export const browserStore: MarkStore = {
  read: () => window.localStorage.getItem(STORE_KEY),
  write: (text) => {
    if (text === null) window.localStorage.removeItem(STORE_KEY);
    else window.localStorage.setItem(STORE_KEY, text);
  },
};

export function countSpots(changes: readonly MarkChange[]): number {
  return new Set(changes.map((change) => `${change.islet} ${change.id}`)).size;
}

export class MarkQueue {
  private state: MarkState;
  private readonly watchers = new Set<() => void>();
  private readonly revisions = new Map<string, string>();
  private running: Promise<void> | null = null;

  constructor(
    private readonly link: MarkLink,
    private readonly store: MarkStore,
  ) {
    this.state = { waiting: readStored(store), trouble: null, stored: true };
    this.set({ stored: this.persist(this.state.waiting) });
  }

  readonly current = (): MarkState => this.state;

  readonly watch = (watcher: () => void): (() => void) => {
    this.watchers.add(watcher);
    return () => this.watchers.delete(watcher);
  };

  revisionOf(key: string): string | undefined {
    return this.revisions.get(key);
  }

  isWaiting(key: string): boolean {
    return this.state.waiting.some((change) => change.key === key);
  }

  add(change: MarkChange): Promise<void> {
    this.replace([...this.state.waiting, change]);
    return this.flush();
  }

  drop(key: string): void {
    this.replace(this.state.waiting.filter((change) => change.key !== key));
  }

  clear(): void {
    this.replace([]);
    this.set({ trouble: null });
  }

  flush(): Promise<void> {
    this.running ??= this.run().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private set(change: Partial<MarkState>): void {
    this.state = { ...this.state, ...change };
    for (const watcher of this.watchers) watcher();
  }

  private persist(waiting: readonly MarkChange[]): boolean {
    try {
      this.store.write(waiting.length > 0 ? JSON.stringify(waiting) : null);
      return true;
    } catch {
      return false;
    }
  }

  private replace(waiting: readonly MarkChange[]): void {
    this.set({ waiting, stored: this.persist(waiting) });
  }

  private async run(): Promise<void> {
    const refused = new Set<string>();
    for (;;) {
      const change = this.state.waiting.find(({ key }) => !refused.has(key));
      if (!change) break;
      const trouble = await this.trySend(change);
      if (trouble === null) {
        this.drop(change.key);
        this.set({ trouble: null });
      } else if (trouble === "full") {
        refused.add(change.key);
      } else {
        this.set({ trouble });
        return;
      }
    }
    if (refused.size > 0) this.set({ trouble: "full" });
  }

  private async trySend(change: MarkChange, rechecked = false): Promise<Trouble | null> {
    try {
      this.revisions.set(change.key, await this.link.send(change));
      return null;
    } catch (error) {
      if (!(error instanceof ApiError)) return "failed";
      if (error.status === 422 && error.message === CHANGES_NOTHING) {
        const saved = await this.link.findSaved(change).catch(() => null);
        if (saved) this.revisions.set(change.key, saved);
        return null;
      }
      if (error.status === 422 && FULL.test(error.message)) return "full";
      if (error.status === 429) {
        this.set({ trouble: "slow" });
        await this.link.wait(error.retryAfter ?? DEFAULT_WAIT_S);
        return this.isWaiting(change.key) ? this.trySend(change, rechecked) : null;
      }
      if (error.status !== 401 && error.status !== 403) return "failed";
      if (rechecked) return error.status === 401 ? "signedOut" : "notEditor";
      const who = await this.link.recheck();
      if (who === "editor") return this.trySend(change, true);
      if (who === "unknown") return "failed";
      return who === "member" ? "notEditor" : "signedOut";
    }
  }
}
