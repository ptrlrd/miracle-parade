"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { ClaimOffer } from "@/app/components/passport/ClaimOffer";
import { MarketShareCard } from "@/app/components/tools/MarketShareCard";
import { usePlanetSaves } from "@/app/components/account/planet-saved";
import { usePlayer } from "@/app/components/account/player-store";
import { useProfileSynced } from "@/app/components/account/session-view";
import { passportPanelView } from "@/lib/passport-gate";
import { playerIsEmpty } from "@/lib/player-profile";
import { PLAYER_NAME_FIELD } from "@/app/components/account/PlayerForm";
import { Button, EmptyState } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { ApiError, editorApi, type PassportState } from "@/lib/editor-api";
import type { SaveOutcome } from "@/lib/latest-saver";
import { PHOTO_CHANGED_EVENT } from "@/lib/passport-photo";
import { readRecipe } from "@/lib/passport-recipe";
import { passportStamp } from "@/lib/passport-stamp";
import { cardThemeId, type CardThemeId } from "@/lib/share-card/card-themes";
import { passportCardPath, type MarketCardFormat } from "@/lib/share-card/market";

export function PassportPanel() {
  const t = useTranslations("marketBoard.card.passport");
  const heading = useId();
  const player = usePlayer();
  const saves = usePlanetSaves();
  const [state, setState] = useState<PassportState | null>(null);
  const [stateTried, setStateTried] = useState(false);
  const synced = useProfileSynced();

  useEffect(() => {
    let current = true;
    editorApi
      .passportState()
      .then((next) => current && setState(next))
      .catch(() => undefined)
      .finally(() => current && setStateTried(true));
    return () => {
      current = false;
    };
  }, [saves]);

  const reload = useCallback(() => {
    editorApi
      .passportState()
      .then(setState)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    window.addEventListener(PHOTO_CHANGED_EVENT, reload);
    return () => window.removeEventListener(PHOTO_CHANGED_EVENT, reload);
  }, [reload]);

  async function changeUid(shown: boolean): Promise<boolean> {
    try {
      setState(await editorApi.setPassportUid(shown));
      return true;
    } catch {
      return false;
    }
  }

  async function changeShape(shape: MarketCardFormat): Promise<boolean> {
    try {
      setState(await editorApi.setPassportShape(shape));
      return true;
    } catch {
      return false;
    }
  }

  async function changeTheme(theme: CardThemeId): Promise<SaveOutcome> {
    try {
      setState(await editorApi.setPassportTheme(theme));
      return "saved";
    } catch (error) {
      return error instanceof ApiError && error.status !== 429 ? "failed" : "retry";
    }
  }

  const view = passportPanelView({
    playerEmpty: playerIsEmpty(player),
    serverHasPassport: state?.kind === "passport",
    profileSynced: synced,
    stateTried,
  });

  function startFilling() {
    const field = document.getElementById(PLAYER_NAME_FIELD);
    field?.scrollIntoView({ block: "center" });
    field?.focus({ preventScroll: true });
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
      <ClaimOffer />
      {view === "loading" && <div aria-hidden className="h-[4.5rem] max-w-[34rem] rounded-ctl bg-raise" />}
      {view === "empty" && (
        <EmptyState
          mark="planet"
          className="max-w-[34rem]"
          action={
            <Button size="compact" onClick={startFilling}>
              {t("emptyAction")}
            </Button>
          }
        >
          {t("emptyLead")}
        </EmptyState>
      )}
      {view === "card" && state && (
        <div className="max-w-[34rem]">
          <MarketShareCard
            name={state.token}
            cardPath={(format) => passportCardPath(state.token, format)}
            stamp={passportStamp([saves, state.showUid, state.photo, state.kind, state.shape, state.theme])}
            kind={state.kind}
            heading={false}
            photo={state.photo}
            shape={{ value: state.shape ?? "wide", onChange: changeShape }}
            theme={{ value: cardThemeId(state.theme), onChange: changeTheme }}
            onPhotoChange={reload}
            recipe={readRecipe(state.recipe)}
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
