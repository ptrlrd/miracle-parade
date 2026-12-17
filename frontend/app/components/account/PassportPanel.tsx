"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { MarketShareCard } from "@/app/components/tools/MarketShareCard";
import { usePlanetSaves } from "@/app/components/account/planet-saved";
import { usePlayer } from "@/app/components/account/player-store";
import { Link } from "@/i18n/navigation";
import { editorApi, type PassportState } from "@/lib/editor-api";
import { passportStamp } from "@/lib/passport-stamp";
import { passportCardPath, type MarketCardFormat } from "@/lib/share-card/market";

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

  async function changeShape(shape: MarketCardFormat): Promise<boolean> {
    try {
      setState(await editorApi.setPassportShape(shape));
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
      {state && (
        <div className="max-w-[34rem]">
          <MarketShareCard
            name={state.token}
            cardPath={(format) => passportCardPath(state.token, format)}
            stamp={passportStamp([saves, state.showUid, state.photo, state.kind, state.shape])}
            kind={state.kind}
            heading={false}
            photo={state.photo}
            shape={{ value: state.shape ?? "wide", onChange: changeShape }}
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
