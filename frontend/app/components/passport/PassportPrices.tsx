"use client";

import { useEffect, useId, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { Locale } from "@/i18n/locales";
import { Button, TextInput } from "@/app/components/ui";
import { ApiError, editorApi, type MarketCatalogCrop, type OwnMarketListing } from "@/lib/editor-api";
import type { GameServer } from "@/lib/daily-reset";
import type { MarketCrop } from "@/lib/market-board";
import { MAX_CARD_CROPS } from "@/lib/share-card/market";
import { listingWithPrices, pricingCrops, type PricesDraft } from "@/lib/passport-prices";

let knownCatalog: Promise<{ crops: MarketCatalogCrop[] }> | null = null;

export async function loadCropCatalog(locale: Locale): Promise<MarketCrop[]> {
  knownCatalog ??= editorApi.marketCatalogCrops();
  try {
    return pricingCrops((await knownCatalog).crops, locale);
  } catch {
    knownCatalog = null;
    return [];
  }
}

export function useCropCatalog(active: boolean): MarketCrop[] {
  const locale = useLocale() as Locale;
  const [crops, setCrops] = useState<MarketCrop[]>([]);
  useEffect(() => {
    if (!active) return;
    let live = true;
    void loadCropCatalog(locale).then((loaded) => live && setCrops(loaded));
    return () => {
      live = false;
    };
  }, [active, locale]);
  return crops;
}

export function useOwnListing(token: string, active: boolean, version = 0): OwnMarketListing | null {
  const [found, setFound] = useState<{ key: string; listing: OwnMarketListing | null } | null>(null);
  const key = `${token}|${version}`;
  useEffect(() => {
    if (!active) return;
    let live = true;
    editorApi
      .myMarketListing(token)
      .then((mine) => live && setFound({ key, listing: mine.listing }))
      .catch(() => live && setFound({ key, listing: null }));
    return () => {
      live = false;
    };
  }, [key, token, active]);
  return found && found.key === key ? found.listing : null;
}

export type ListingResult = { ok: true; token: string | null } | { ok: false; message: string };

export async function listPassportPrices({
  own,
  identity,
  crops,
  token,
}: {
  own: OwnMarketListing | null;
  identity: { starCode: string; server: GameServer; name: string };
  crops: { id: string; price: number }[];
  token: string;
}): Promise<ListingResult> {
  try {
    const saved = await editorApi.saveMarketListing(listingWithPrices(own, identity, crops), token);
    return { ok: true, token: saved.token };
  } catch (error) {
    return { ok: false, message: error instanceof ApiError && (error.status === 422 || error.reason === "overwrite") ? error.message : "" };
  }
}

export function PassportPrices({
  draft,
  crops,
  badId,
  existing,
  listed,
  onListed,
  canList,
  onChange,
}: {
  draft: PricesDraft;
  crops: readonly MarketCrop[];
  badId: string | null;
  existing: boolean;
  listed: boolean;
  onListed: (next: boolean) => void;
  canList: boolean;
  onChange: (next: PricesDraft) => void;
}) {
  const t = useTranslations("passportPrices");
  const id = useId();
  if (draft.rows.length === 0) return null;
  const nameOf = (key: string) => crops.find((crop) => crop.id === key)?.name ?? key;
  const bad = badId ? crops.find((crop) => crop.id === badId) : undefined;
  const edit = (key: string, price: string) =>
    onChange({ dirty: true, rows: draft.rows.map((row) => (row.id === key ? { ...row, price } : row)) });
  const remove = (key: string) => onChange({ dirty: true, rows: draft.rows.filter((row) => row.id !== key) });
  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-2 rounded-ctl bg-note p-3 col-span-full">
      <div>
        <h3 id={`${id}-title`} className="text-small font-bold">
          {t("title")}
        </h3>
        <p className="text-fine text-muted">{t("lead")}</p>
      </div>
      <ul className="flex max-w-xl flex-col gap-2">
        {draft.rows.map((row) => {
          const crop = crops.find((each) => each.id === row.id);
          return (
            <li key={row.id} className="grid grid-cols-[minmax(0,1fr)_6.5rem_auto] items-center gap-2">
              <label htmlFor={`${id}-${row.id}`} className="min-w-0 truncate text-small font-bold">
                {nameOf(row.id)}
                {crop && (
                  <span className="block truncate text-fine font-normal text-muted">
                    {t("range", { min: crop.min, max: crop.max })}
                  </span>
                )}
              </label>
              <TextInput
                id={`${id}-${row.id}`}
                value={row.price}
                onChange={(event) => edit(row.id, event.target.value.replace(/\D/g, ""))}
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={7}
                autoComplete="off"
                aria-invalid={badId === row.id}
              />
              <Button
                type="button"
                variant="quiet"
                size="sm"
                className="min-h-11!"
                aria-label={t("remove", { crop: nameOf(row.id) })}
                onClick={() => remove(row.id)}
              >
                {t("removeShort")}
              </Button>
            </li>
          );
        })}
      </ul>
      {draft.rows.length > MAX_CARD_CROPS && (
        <p className="text-fine font-bold">{t("cardShowsFirst", { count: MAX_CARD_CROPS })}</p>
      )}
      {bad && (
        <p role="alert" className="text-fine font-bold text-danger">
          {t("badPrice", { crop: bad.name, min: bad.min, max: bad.max })}
        </p>
      )}
      <div className="flex flex-col gap-1 border-t border-line pt-2">
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-small font-bold">
          <input
            type="checkbox"
            checked={listed && canList}
            disabled={!canList}
            onChange={(event) => onListed(event.target.checked)}
            className="size-4 flex-none accent-[var(--action)]"
          />
          <span>{t(existing ? "updateListing" : "alsoList")}</span>
        </label>
        <p className="text-fine text-muted">
          {!canList ? t("needsCode") : existing ? t("updateHint") : t("listHint")}
        </p>
      </div>
    </section>
  );
}
