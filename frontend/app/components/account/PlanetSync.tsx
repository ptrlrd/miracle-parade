"use client";

import { announcePlanetSaved } from "./planet-saved";
import { useEffect } from "react";
import {
  CHARACTER_EVENT,
  readCharacter,
  setCharacter,
} from "@/app/components/character/character-store";
import { DAILY_EVENT, readDaily, writeDaily } from "@/app/components/daily/daily-store";
import {
  FOUND_EVENT,
  clearFoundPending,
  forgetFoundPending,
  foundChanges,
  keepAddsOnly,
  queueFoundAdds,
  readFound,
  readFoundPending,
  replaceFound,
  withPending,
} from "@/app/components/found/found-store";
import {
  PLANET_EVENT,
  readMyPlanet,
  readPlanetName,
  setMyPlanet,
  setPlanetName,
} from "@/app/components/planet/my-planet";
import { EMPTY_LOOK } from "@/lib/character";
import { setSyncedUser } from "@/lib/synced-user";
import { syncRetryDelay } from "@/lib/sync-retry";
import { editorApi, type PlanetProfile } from "@/lib/editor-api";
import type { EntityKind } from "@/types/game-data";
import { EMPTY_PLAYER, mergePlayer } from "@/lib/player-profile";
import { setSignOutSteps, useAccount } from "./account-store";
import { PLAYER_EVENT, readPlayer, setPlayer } from "./player-store";

const SYNC_KEY = "mp-sync";
const EMPTY_DAILY = { day: "", done: [], custom: [] };
const PUSH_DELAY = 1500;

interface SyncState {
  user: string;
  dirty: boolean;
}

function readSync(): SyncState | null {
  try {
    const data: unknown = JSON.parse(window.localStorage.getItem(SYNC_KEY) ?? "null");
    if (data && typeof data === "object" && typeof (data as SyncState).user === "string") {
      return { user: (data as SyncState).user, dirty: Boolean((data as SyncState).dirty) };
    }
  } catch {
  }
  return null;
}

function writeSync(state: SyncState): void {
  try {
    window.localStorage.setItem(SYNC_KEY, JSON.stringify(state));
  } catch {
  }
}

function forgetSync(): void {
  try {
    window.localStorage.removeItem(SYNC_KEY);
  } catch {
  }
}

function hasPendingFound(): boolean {
  return Object.keys(readFoundPending()).length > 0;
}

function localProfile(): Omit<PlanetProfile, "found"> {
  return {
    name: readPlanetName(),
    galaxy: readMyPlanet(),
    daily: readDaily(),
    character: readCharacter() ?? EMPTY_LOOK,
    player: readPlayer(),
  };
}

export function PlanetSync() {
  const account = useAccount();
  const userId = account.status === "signedIn" ? account.me.user.id : null;

  useEffect(() => {
    if (!userId) return;
    const known = readSync()?.user === userId;
    let stopped = false;
    let applying = false;
    let changes = 0;
    let timer: number | undefined;
    let retryTimer: number | undefined;
    let running = false;
    let adopted = false;
    let failures = 0;

    const adoptFound = (server: Record<string, string>) => {
      applying = true;
      replaceFound(withPending(server, readFoundPending()));
      applying = false;
    };

    const flushFound = async () => {
      const sent = readFoundPending();
      if (Object.keys(sent).length === 0) return;
      const changes = foundChanges(sent);
      await editorApi.changeFound(changes);
      clearFoundPending(
        Object.fromEntries(
          Object.entries(sent).filter(([id]) => id in changes.add || changes.remove.includes(id)),
        ),
      );
    };

    const apply = (profile: PlanetProfile) => {
      applying = true;
      setPlanetName(profile.name);
      setMyPlanet(profile.galaxy);
      replaceFound(withPending(profile.found, readFoundPending()) as Record<string, EntityKind>);
      writeDaily(profile.daily ?? EMPTY_DAILY);
      setCharacter(profile.character ?? null);
      setPlayer(profile.player);
      applying = false;
    };

    const push = async () => {
      const sent = changes;
      try {
        await flushFound();
        const saved = await editorApi.savePlanet(localProfile());
        if (stopped) return;
        adoptFound(saved.found);
        if (sent === changes) writeSync({ user: userId, dirty: false });
        announcePlanetSaved();
        if (hasPendingFound()) timer = window.setTimeout(() => void push(), PUSH_DELAY);
      } catch {
      }
    };

    const onChange = () => {
      if (applying) return;
      changes += 1;
      if (known) writeSync({ user: userId, dirty: true });
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void push(), PUSH_DELAY);
    };

    const start = async (): Promise<boolean> => {
      let server: PlanetProfile;
      try {
        server = await editorApi.planet();
      } catch {
        return false;
      }
      if (stopped) return true;
      const mine = localProfile();
      if (!known) {
        keepAddsOnly();
        queueFoundAdds(readFound(), server.found);
        apply({
          name: mine.name || server.name,
          galaxy: mine.galaxy || server.galaxy,
          found: server.found,
          daily: {
            day: mine.daily.day || server.daily?.day || "",
            done: mine.daily.day ? mine.daily.done : (server.daily?.done ?? []),
            custom: [...new Set([...(server.daily?.custom ?? []), ...mine.daily.custom])].slice(0, 20),
          },
          character: readCharacter() ?? server.character,
          player: mergePlayer(mine.player ?? EMPTY_PLAYER, server.player ?? EMPTY_PLAYER),
        });
        writeSync({ user: userId, dirty: true });
        await push();
      } else if (readSync()?.dirty || changes > 0 || hasPendingFound()) {
        await push();
      } else {
        apply(server);
      }
      if (!stopped) setSyncedUser(userId);
      return true;
    };

    const begin = async () => {
      if (running || adopted || stopped) return;
      running = true;
      window.clearTimeout(retryTimer);
      let done = false;
      try {
        done = await start();
      } catch {
        done = false;
      }
      running = false;
      if (done) {
        adopted = true;
        return;
      }
      failures += 1;
      const delay = syncRetryDelay(failures);
      if (!stopped && delay !== null) retryTimer = window.setTimeout(() => void begin(), delay);
    };

    const onOnline = () => {
      if (adopted || running) return;
      failures = 0;
      void begin();
    };

    const steps = {
      before: async () => {
        window.clearTimeout(timer);
        if (readSync()?.dirty || changes > 0 || hasPendingFound()) await push();
      },
      after: () => {
        if (readSync()?.dirty) return;
        forgetFoundPending();
        apply({ name: "", galaxy: "", found: {}, daily: EMPTY_DAILY });
        forgetSync();
      },
    };

    window.addEventListener(FOUND_EVENT, onChange);
    window.addEventListener(PLANET_EVENT, onChange);
    window.addEventListener(DAILY_EVENT, onChange);
    window.addEventListener(CHARACTER_EVENT, onChange);
    window.addEventListener(PLAYER_EVENT, onChange);
    window.addEventListener("online", onOnline);
    setSignOutSteps(steps);
    void begin();
    return () => {
      stopped = true;
      setSyncedUser(null);
      setSignOutSteps(null);
      window.clearTimeout(timer);
      window.clearTimeout(retryTimer);
      window.removeEventListener("online", onOnline);
      window.removeEventListener(FOUND_EVENT, onChange);
      window.removeEventListener(PLANET_EVENT, onChange);
      window.removeEventListener(DAILY_EVENT, onChange);
      window.removeEventListener(CHARACTER_EVENT, onChange);
      window.removeEventListener(PLAYER_EVENT, onChange);
    };
  }, [userId]);

  return null;
}
