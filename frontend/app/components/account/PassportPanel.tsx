"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { PieceSearch } from "@/app/components/blueprints/BlueprintForm";
import { usePieceIndex } from "@/app/components/blueprints/BlueprintParts";
import { setProfile, useSocial } from "@/app/components/blueprints/social-store";
import { PieceList } from "@/app/components/profile/ProfileParts";
import { Notice } from "@/app/components/contribute/shared";
import { MarketShareCard } from "@/app/components/tools/MarketShareCard";
import { announcePlanetSaved, usePlanetSaves } from "@/app/components/account/planet-saved";
import { usePlayer } from "@/app/components/account/player-store";
import { Link } from "@/i18n/navigation";
import { editorApi, type PassportState } from "@/lib/editor-api";
import { NEIGHBORS_MAX, withPiece } from "@/lib/profile-details";
import { passportStamp } from "@/lib/passport-stamp";
import { passportCardPath } from "@/lib/share-card/market";

const NEIGHBOR_KINDS = ["neighbor"] as const;

function BestFriends() {
  const t = useTranslations("marketBoard.card.passport.friends");
  const social = useSocial();
  const index = usePieceIndex();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const player = usePlayer();
  if (social.status !== "ready") return null;
  const friends = social.me.profile?.neighbors ?? [];
  if (!social.me.profile && !player.name) {
    return <p className="max-w-[34rem] text-small text-muted">{t("needName")}</p>;
  }

  async function save(next: string[]) {
    setBusy(true);
    setFailed(false);
    try {
      setProfile((await editorApi.saveNeighbors(next)).profile);
      announcePlanetSaved();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex max-w-[34rem] min-w-0 flex-col gap-2" role="group" aria-label={t("title")}>
      <span className="text-small font-bold">{t("title")}</span>
      <span className="text-fine text-muted">{t("hint")}</span>
      {friends.length > 0 && (
        <PieceList refs={friends} index={index} onRemove={busy ? undefined : (ref) => void save(friends.filter((each) => each !== ref))} />
      )}
      {friends.length < NEIGHBORS_MAX && !busy && (
        <PieceSearch
          kinds={NEIGHBOR_KINDS}
          label={t("find")}
          invalid={false}
          onAdd={(ref) => void save(withPiece(friends, ref, NEIGHBORS_MAX))}
        />
      )}
      {busy && <p className="text-small text-muted">{t("saving")}</p>}
      {failed && <Notice tone="error">{t("failed")}</Notice>}
    </div>
  );
}

export function PassportPanel() {
  const t = useTranslations("marketBoard.card.passport");
  const heading = useId();
  const player = usePlayer();
  const saves = usePlanetSaves();
  const [state, setState] = useState<PassportState | null>(null);

  useEffect(() => {
    let current = true;
    editorApi
      .passportState()
      .then((next) => current && setState(next))
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [saves]);

  function reload() {
    editorApi
      .passportState()
      .then(setState)
      .catch(() => undefined);
  }

  async function changeUid(shown: boolean): Promise<boolean> {
    try {
      setState(await editorApi.setPassportUid(shown));
      return true;
    } catch {
      return false;
    }
  }

  return (
    <section
      id="passport"
      aria-labelledby={heading}
      className="mt-8 flex scroll-mt-24 flex-col gap-3 border-t-4 border-dotted border-line pt-7"
    >
      <div>
        <h2 id={heading}>{t("title")}</h2>
        <p className="mt-1 max-w-measure text-small text-muted">{t("lead")}</p>
      </div>
      <BestFriends />
      {state && (
        <div className="max-w-[34rem]">
          <MarketShareCard
            name={state.token}
            cardPath={(format) => passportCardPath(state.token, format)}
            stamp={passportStamp([saves, state.showUid, state.photo, state.kind])}
            kind={state.kind}
            photo={state.photo}
            onPhotoChange={reload}
            uid={{ available: player.uid !== "", shown: state.showUid, onChange: changeUid }}
          />
          <Link href="/market" className="link mt-3 inline-flex min-h-11 items-center text-small font-bold">
            {t("market")}
          </Link>
        </div>
      )}
    </section>
  );
}
