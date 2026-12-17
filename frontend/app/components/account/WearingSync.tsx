"use client";

import { useEffect, useState } from "react";
import { useAccount } from "@/app/components/account/account-store";
import { usePieceIndex } from "@/app/components/blueprints/BlueprintParts";
import { setProfile, useSocial } from "@/app/components/blueprints/social-store";
import { useCharacter } from "@/app/components/character/character-store";
import { useCharacterManifest } from "@/app/components/character/manifest-store";
import { editorApi } from "@/lib/editor-api";
import type { Look } from "@/lib/character";
import { wearingSignature, wearingUpdate } from "@/lib/wearing-sync";

const SYNCED_KEY = "mp-wearing-sync";
const PUSH_DELAY = 1500;

function readSynced(): string | null {
  try {
    return window.localStorage.getItem(SYNCED_KEY);
  } catch {
    return null;
  }
}

function writeSynced(signature: string): void {
  try {
    window.localStorage.setItem(SYNCED_KEY, signature);
  } catch {
  }
}

function Run({
  userId,
  current,
  look,
  signature,
  onDone,
}: {
  userId: string;
  current: string[];
  look: Look;
  signature: string;
  onDone: (signature: string) => void;
}) {
  const source = useCharacterManifest(true);
  const index = usePieceIndex();
  const manifest = source.status === "ready" ? source.manifest : null;

  useEffect(() => {
    if (!manifest || !index) return;
    const refs = wearingUpdate({
      signedIn: Boolean(userId),
      current,
      look,
      slots: manifest.slots,
      refOf: (id) => manifest.pieces[String(id)]?.ref ?? `clothing.${id}`,
      known: (ref) => index.has(ref),
    });
    if (refs === null) {
      writeSynced(signature);
      onDone(signature);
      return;
    }
    let stopped = false;
    const timer = window.setTimeout(() => {
      editorApi
        .saveWearing(refs)
        .then((saved) => {
          if (stopped) return;
          setProfile(saved.profile);
          writeSynced(signature);
          onDone(signature);
        })
        .catch(() => {});
    }, PUSH_DELAY);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [manifest, index, userId, current, look, signature, onDone]);

  return null;
}

export function WearingSync() {
  const account = useAccount();
  const social = useSocial();
  const look = useCharacter();
  const [synced, setSynced] = useState<string | null>(readSynced);
  const userId = account.status === "signedIn" ? account.me.user.id : null;
  const profile = social.status === "ready" ? social.me.profile : null;
  if (!userId || !profile || !look) return null;
  const signature = wearingSignature(userId, look);
  if (signature === synced) return null;
  return <Run userId={userId} current={profile.wearing} look={look} signature={signature} onDone={setSynced} />;
}
