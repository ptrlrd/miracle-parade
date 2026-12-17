"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useAccount } from "@/app/components/account/account-store";
import { useSocial } from "@/app/components/blueprints/social-store";
import { useCharacter } from "@/app/components/character/character-store";
import { loadOnce } from "@/lib/load-once";
import { getSyncedUser, isSyncedFor, subscribeSyncedUser } from "@/lib/synced-user";
import { readSynced } from "@/lib/wearing-synced";
import { wearingSignature } from "@/lib/wearing-sync";

type RunComponent = (typeof import("./WearingRun"))["default"];

const loadRun = loadOnce(() => import("./WearingRun"));

export function WearingSync() {
  const account = useAccount();
  const social = useSocial();
  const look = useCharacter();
  const syncedUser = useSyncExternalStore(subscribeSyncedUser, getSyncedUser, () => null);
  const [synced, setSynced] = useState<string | null>(readSynced);
  const [Run, setRun] = useState<RunComponent | null>(null);
  const userId = account.status === "signedIn" ? account.me.user.id : null;
  const profile = social.status === "ready" ? social.me.profile : null;
  const ready = Boolean(userId && profile && look && isSyncedFor(userId, syncedUser));
  const signature = userId && look ? wearingSignature(userId, look) : null;
  const wanted = ready && signature !== synced;

  useEffect(() => {
    if (!wanted || Run) return;
    let current = true;
    void loadRun().then((module) => {
      if (current && module) setRun(() => module.default);
    });
    return () => {
      current = false;
    };
  }, [wanted, Run]);

  if (!wanted || !Run || !userId || !profile || !look || !signature) return null;
  return <Run userId={userId} current={profile.wearing} look={look} signature={signature} onDone={setSynced} />;
}
