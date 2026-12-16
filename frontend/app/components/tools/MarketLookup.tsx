"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Notice } from "@/app/components/contribute/shared";
import { Button, IconTile, Tag, TextInput } from "@/app/components/ui";
import { cropArt, type MarketCatalog } from "@/lib/market-board";
import {
  STAR_CODE_INPUT_MAX,
  readStarCode,
  siteServer,
  type LookupPlanet,
} from "@/lib/star-code";
import type { PlanetLookupState } from "@/app/components/tools/use-planet-lookup";

function WaitingDots() {
  return (
    <span aria-hidden className="inline-flex items-center gap-1">
      {[0, 1, 2].map((at) => (
        <span
          key={at}
          className="size-2 rounded-full bg-action motion-safe:animate-[ask-dot_1.2s_ease-in-out_infinite]"
          style={{ animationDelay: `${at * 0.18}s` }}
        />
      ))}
    </span>
  );
}

function FoundPlanet({ planet, catalog }: { planet: LookupPlanet; catalog: MarketCatalog }) {
  const t = useTranslations("marketBoard.lookup");
  const serverName = useTranslations("server.names");
  const site = siteServer(planet.server);
  const goods = planet.glenn.items.flatMap(
    (item) => catalog.goods.find((good) => good.id === item.key) ?? [],
  );
  return (
    <div className="flex flex-col gap-2.5 rounded-ctl border-2 border-line bg-paper px-3 py-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-display text-lead font-extrabold tracking-wide tabular-nums">
          {planet.code}
        </span>
        {site && <Tag>{serverName(site)}</Tag>}
        {planet.name && <span className="text-small font-bold">{planet.name}</span>}
      </div>
      {planet.greenmarket.crops.length > 0 ? (
        <ul className="flex flex-col gap-1.5" aria-label={t("cropsLabel")}>
          {planet.greenmarket.crops.map((crop) => {
            const known = catalog.crops.find((each) => each.id === crop.key);
            const name = known?.name ?? crop.name ?? crop.key;
            return (
              <li key={crop.key} className="flex items-center gap-2.5">
                <IconTile entity={known ? cropArt(known) : undefined} size="sm" />
                <span className="min-w-0 flex-1 leading-tight font-extrabold break-words">{name}</span>
                {crop.coin !== null && (
                  <span className="text-small font-extrabold tabular-nums">
                    {t("coin", { coin: crop.coin })}
                    {crop.pct !== null && (
                      <span className="ml-1.5 font-bold text-muted">
                        {t("percent", { percent: crop.pct })}
                      </span>
                    )}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-small text-muted">{t("noCrops")}</p>
      )}
      <p className="text-small font-bold">{t("goods", { count: planet.glenn.count })}</p>
      {goods.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {goods.map((good) => (
            <li
              key={good.id}
              className="inline-flex items-center gap-1.5 rounded-full border-2 border-line bg-chip py-0.5 pr-2.5 pl-1 text-fine font-bold"
            >
              <IconTile
                entity={{ id: good.id, kind: good.kind, ...(good.icon ? { icon: good.icon } : {}) }}
                size="xs"
              />
              {good.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function MarketLookup({
  state,
  catalog,
  initialCode,
  ownListingId,
  onStart,
  onReset,
  onDone,
  onEdit,
}: {
  state: PlanetLookupState;
  catalog: MarketCatalog;
  initialCode: string;
  ownListingId: string | null;
  onStart: (typed: string) => void;
  onReset: () => void;
  onDone: () => void;
  onEdit: () => void;
}) {
  const t = useTranslations("marketBoard.lookup");
  const fb = useTranslations("friendBoard");
  const uid = useId();
  const [typed, setTyped] = useState(() => (readStarCode(initialCode) ? initialCode : ""));

  const start = () => {
    if (typed.trim() !== "") onStart(typed);
  };

  if (state.phase === "asking" || state.phase === "waiting") {
    const job = state.phase === "waiting" ? state.job : null;
    const line =
      job?.status === "running"
        ? t("running", { code: state.star.code })
        : job && job.position > 0
          ? t("queued", { count: job.position })
          : t("next", { code: state.star.code });
    return (
      <div className="flex flex-col gap-3">
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col gap-2 rounded-ctl border-2 border-line bg-note px-3.5 py-3"
        >
          <span className="flex items-center gap-2.5 font-extrabold">
            <WaitingDots />
            {line}
          </span>
          <span className="text-small text-muted">
            {job?.paused ? t("paused") : t("patience")}
          </span>
        </div>
        <div>
          <Button variant="secondary" onClick={onReset} className="min-h-11">
            {t("stop")}
          </Button>
        </div>
      </div>
    );
  }

  if (state.phase === "ok") {
    const planet = state.job.planet;
    const mine = planet !== null && planet.id === ownListingId;
    return (
      <div className="flex flex-col gap-3">
        <p className="text-small font-bold">
          {planet === null ? t("listedGone") : mine ? t("found") : t("alreadyListed")}
        </p>
        {planet && <FoundPlanet planet={planet} catalog={catalog} />}
        <div className="flex flex-wrap gap-2">
          <Button onClick={onDone} className="min-h-12">
            {mine ? t("confirm") : t("done")}
          </Button>
          {mine && (
            <Button variant="secondary" onClick={onEdit} className="min-h-12">
              {t("edit")}
            </Button>
          )}
          {!mine && (
            <Button variant="secondary" onClick={onReset} className="min-h-12">
              {t("again")}
            </Button>
          )}
        </div>
      </div>
    );
  }

  const failure = state.phase === "failed" ? state.why : null;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-small text-muted">{t("intro")}</p>
      <label htmlFor={`${uid}-code`} className="flex min-w-0 flex-col gap-1 text-small font-bold">
        {fb("starCode")}
        <TextInput
          id={`${uid}-code`}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            start();
          }}
          maxLength={STAR_CODE_INPUT_MAX}
          placeholder="EUR-AB23CD34"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          enterKeyHint="search"
          aria-describedby={`${uid}-hint`}
          aria-invalid={failure === "shape" || undefined}
          className="h-12 font-display text-lead font-extrabold tracking-wide sm:h-12 sm:text-lead"
        />
        <span id={`${uid}-hint`} className="text-fine font-normal text-muted">
          {t("hint")}
        </span>
      </label>
      {failure && <Notice tone="error">{t(`why.${failure}`)}</Notice>}
      <div>
        <Button onClick={start} disabled={typed.trim() === ""} className="min-h-12">
          {t("start")}
        </Button>
      </div>
    </div>
  );
}
