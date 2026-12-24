"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { PieceSearch } from "@/app/components/blueprints/BlueprintForm";
import { usePieceIndex } from "@/app/components/blueprints/BlueprintParts";
import { setProfile, useSocial } from "@/app/components/blueprints/social-store";
import { PieceList } from "@/app/components/profile/ProfileParts";
import { Notice } from "@/app/components/contribute/shared";
import { announcePlanetSaved } from "@/app/components/account/planet-saved";
import { usePlayer } from "@/app/components/account/player-store";
import { editorApi } from "@/lib/editor-api";
import { canPickEntry, pickableRefs } from "@/lib/neighbor-picture";
import { NEIGHBORS_MAX, withPiece } from "@/lib/profile-details";

const NEIGHBOR_KINDS = ["neighbor"] as const;

export function BestFriendsField({ staged = null, unsaved = false }: { staged?: string[] | null; unsaved?: boolean }) {
  const t = useTranslations("marketBoard.card.passport.friends");
  const social = useSocial();
  const index = usePieceIndex();
  const player = usePlayer();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const inFlight = useRef(false);
  if (social.status !== "ready") return null;
  const saved = social.me.profile?.neighbors ?? [];
  const friends = pickableRefs(staged ?? saved, index);
  const needsName = !social.me.profile && !player.name;

  async function save(next: string[]) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setFailed(false);
    try {
      setProfile((await editorApi.saveNeighbors(next)).profile);
      announcePlanetSaved();
    } catch {
      setFailed(true);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-2 sm:col-span-2" role="group" aria-label={t("title")}>
      <div className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-small font-bold">{t("title")}</span>
          <span role="status" className="text-fine text-muted">
            {busy ? t("saving") : ""}
          </span>
        </div>
        <span className="text-fine text-muted">
          {staged ? (unsaved ? t("unsaved") : t("staged")) : needsName ? t("needName") : t("hint")}
        </span>
      </div>
      {(staged || !needsName) && friends.length > 0 && (
        <PieceList
          refs={friends}
          index={index}
          onRemove={busy || staged ? undefined : (ref) => void save(friends.filter((each) => each !== ref))}
        />
      )}
      {!staged && !needsName && friends.length < NEIGHBORS_MAX && (
        <PieceSearch
          kinds={NEIGHBOR_KINDS}
          label={t("find")}
          placeholder={t("placeholder")}
          exclude={friends}
          only={canPickEntry}
          invalid={false}
          disabled={busy}
          onAdd={(ref) => void save(withPiece(friends, ref, NEIGHBORS_MAX))}
        />
      )}
      {failed && <Notice tone="error">{t("failed")}</Notice>}
    </div>
  );
}
