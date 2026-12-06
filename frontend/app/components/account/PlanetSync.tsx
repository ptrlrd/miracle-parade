"use client";

import { useEffect } from "react";
import { FOUND_EVENT, readFound, replaceFound } from "@/app/components/found/found-store";
import {
  PLANET_EVENT,
  readMyPlanet,
  readPlanetName,
  setMyPlanet,
  setPlanetName,
} from "@/app/components/planet/my-planet";
import { editorApi, type PlanetProfile } from "@/lib/editor-api";
import type { EntityKind } from "@/types/game-data";
import { setSignOutSteps, useAccount } from "./account-store";

const SYNC_KEY = "mp-sync";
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

function localProfile(): PlanetProfile {
  return { name: readPlanetName(), galaxy: readMyPlanet(), found: { ...readFound() } };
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

    const apply = (profile: PlanetProfile) => {
      applying = true;
      setPlanetName(profile.name);
      setMyPlanet(profile.galaxy);
      replaceFound(profile.found as Record<string, EntityKind>);
      applying = false;
    };

    const push = async () => {
      const sent = changes;
      try {
        await editorApi.savePlanet(localProfile());
        if (!stopped && sent === changes) writeSync({ user: userId, dirty: false });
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

    const start = async () => {
      let server: PlanetProfile;
      try {
        server = await editorApi.planet();
      } catch {
        return;
      }
      if (stopped) return;
      const mine = localProfile();
      if (!known) {
        apply({
          name: mine.name || server.name,
          galaxy: mine.galaxy || server.galaxy,
          found: { ...server.found, ...mine.found },
        });
        writeSync({ user: userId, dirty: true });
        await push();
      } else if (readSync()?.dirty || changes > 0) {
        await push();
      } else {
        apply(server);
      }
    };

    const steps = {
      before: async () => {
        window.clearTimeout(timer);
        if (readSync()?.dirty || changes > 0) await push();
      },
      after: () => {
        if (readSync()?.dirty) return;
        apply({ name: "", galaxy: "", found: {} });
        forgetSync();
      },
    };

    window.addEventListener(FOUND_EVENT, onChange);
    window.addEventListener(PLANET_EVENT, onChange);
    setSignOutSteps(steps);
    void start();
    return () => {
      stopped = true;
      setSignOutSteps(null);
      window.clearTimeout(timer);
      window.removeEventListener(FOUND_EVENT, onChange);
      window.removeEventListener(PLANET_EVENT, onChange);
    };
  }, [userId]);

  return null;
}
