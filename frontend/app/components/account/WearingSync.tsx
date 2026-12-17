"use client";

import dynamic from "next/dynamic";
import { useState, useSyncExternalStore } from "react";
import { useAccount } from "@/app/components/account/account-store";
import { useSocial } from "@/app/components/blueprints/social-store";
import { useCharacter } from "@/app/components/character/character-store";
import { getSyncedUser, isSyncedFor, subscribeSyncedUser } from "@/lib/synced-user";
import { readSynced } from "@/lib/wearing-synced";
import { wearingSignature } from "@/lib/wearing-sync";

const WearingRun = dynamic(() => import("./WearingRun"), { ssr: false });

export function WearingSync() {
  const account = useAccount();
  const social = useSocial();
  const look = useCharacter();
  const syncedUser = useSyncExternalStore(subscribeSyncedUser, getSyncedUser, () => null);
  const [synced, setSynced] = useState<string | null>(readSynced);
  const userId = account.status === "signedIn" ? account.me.user.id : null;
  const profile = social.status === "ready" ? social.me.profile : null;
  if (!userId || !profile || !look || !isSyncedFor(userId, syncedUser)) return null;
  const signature = wearingSignature(userId, look);
  if (signature === synced) return null;
  return <WearingRun userId={userId} current={profile.wearing} look={look} signature={signature} onDone={setSynced} />;
}
