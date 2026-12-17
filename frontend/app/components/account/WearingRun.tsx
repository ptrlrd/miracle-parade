"use client";

import { useEffect } from "react";
import { usePieceIndex } from "@/app/components/blueprints/BlueprintParts";
import { setProfile } from "@/app/components/blueprints/social-store";
import { useCharacterManifest } from "@/app/components/character/manifest-store";
import { editorApi } from "@/lib/editor-api";
import type { Look } from "@/lib/character";
import { writeSynced } from "@/lib/wearing-synced";
import { wearingUpdate } from "@/lib/wearing-sync";

const PUSH_DELAY = 1500;
const RETRY_DELAY = 20000;

export default function WearingRun({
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
    let timer: number | undefined;
    const attempt = (retry: boolean) => {
      editorApi
        .saveWearing(refs)
        .then((saved) => {
          if (stopped) return;
          setProfile(saved.profile);
          writeSynced(signature);
          onDone(signature);
        })
        .catch(() => {
          if (stopped || !retry) return;
          timer = window.setTimeout(() => attempt(false), RETRY_DELAY);
        });
    };
    timer = window.setTimeout(() => attempt(true), PUSH_DELAY);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [manifest, index, userId, current, look, signature, onDone]);

  return null;
}
