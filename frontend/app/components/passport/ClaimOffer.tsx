"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { announcePlanetSaved } from "@/app/components/account/planet-saved";
import { reloadSocial } from "@/app/components/blueprints/social-store";
import { Notice } from "@/app/components/contribute/shared";
import { readMarketToken } from "@/app/components/tools/market-store";
import { Button } from "@/app/components/ui";
import { readCharacter } from "@/app/components/character/character-store";
import { applyClaim, replacesOutfit } from "./apply-claim";
import { ApiError, editorApi, type AnonymousPassportState } from "@/lib/editor-api";
import { announcePhotoChange } from "@/lib/passport-photo";
import { PortraitOffer } from "./PortraitOffer";

type Phase = "ready" | "moving" | "conflict" | "done" | "failed" | "later";

export function ClaimOffer() {
  return (
    <>
      <ClaimNotice />
      <PortraitOffer />
    </>
  );
}

function ClaimNotice() {
  const t = useTranslations("passportMaker.claim");
  const [found, setFound] = useState<AnonymousPassportState | null>(null);
  const [phase, setPhase] = useState<Phase>("ready");
  const [friendsLeft, setFriendsLeft] = useState(false);

  useEffect(() => {
    const token = readMarketToken();
    if (!token) return;
    let current = true;
    editorApi
      .anonymousPassport(token)
      .then((answer) => current && setFound(answer.passport))
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, []);

  async function move(overwrite: boolean) {
    setPhase("moving");
    try {
      const answer = await editorApi.claimAnonymousPassport(readMarketToken(), overwrite);
      applyClaim(answer);
      reloadSocial();
      announcePlanetSaved();
      announcePhotoChange();
      setFriendsLeft(Boolean(answer.friendsRefused));
      setPhase("done");
    } catch (error) {
      setPhase(error instanceof ApiError && error.status === 409 ? "conflict" : "failed");
    }
  }

  if (phase === "done") {
    return (
      <Notice tone="done" className="max-w-[34rem]">
        {t("done")}
        {friendsLeft && ` ${t("friends")}`}
      </Notice>
    );
  }
  if (!found || phase === "later") return null;
  const outfitAtStake = replacesOutfit(found.look, readCharacter());

  return (
    <section aria-label={t("title")} className="flex max-w-[34rem] flex-col gap-2 rounded-ctl bg-note p-3.5">
      <p className="text-small font-bold">
        {phase === "conflict"
          ? t(outfitAtStake ? "conflictOutfit" : "conflict")
          : found.player.name
            ? t("body", { name: found.player.name })
            : t("bodyPlain")}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button className="min-h-11" disabled={phase === "moving"} onClick={() => void move(phase === "conflict")}>
          {phase === "moving" ? t("moving") : phase === "conflict" ? t("replace") : t("move")}
        </Button>
        <Button variant="quiet" className="min-h-11" disabled={phase === "moving"} onClick={() => setPhase("later")}>
          {t("keep")}
        </Button>
      </div>
      {phase === "failed" && <Notice tone="error">{t("failed")}</Notice>}
    </section>
  );
}
