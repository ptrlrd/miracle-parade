"use client";

import { useEffect, useState } from "react";
import type { PlanetOffer } from "@/app/components/tools/MarketParts";
import type { GameServer } from "@/lib/daily-reset";
import { editorApi, type MarketOffersPage } from "@/lib/editor-api";
import { currentOffers } from "@/lib/market-live";

export interface MarketOffers {
  offers: readonly PlanetOffer[];
  planets: number;
  state: "loading" | "ready" | "failed";
  more: (() => void) | null;
  retry: () => void;
}

interface OfferList {
  offers: readonly PlanetOffer[];
  planets: number;
}

interface Pages extends OfferList {
  key: string;
  answered: boolean;
  next: number | null;
  state: MarketOffers["state"];
}

export function withPage(held: readonly PlanetOffer[], page: Pick<MarketOffersPage, "offers">): PlanetOffer[] {
  const shown = new Set(held.map((offer) => offer.starCode));
  return [...held, ...page.offers.filter((offer) => !shown.has(offer.starCode))];
}

export function shownOffers(
  loaded: (OfferList & { answered: boolean }) | null,
  board: OfferList | undefined,
  nowMs: number | null,
): OfferList {
  const { offers, planets } = (loaded?.answered ? loaded : board) ?? { offers: [], planets: 0 };
  return nowMs === null ? { offers, planets } : currentOffers(offers, planets, nowMs);
}

export function useMarketOffers(
  server: GameServer,
  item: string | null,
  stamp: number,
  board: OfferList | undefined,
  nowMs: number | null,
): MarketOffers {
  const [tries, setTries] = useState(0);
  const [asking, setAsking] = useState<{ key: string; offset: number } | null>(null);
  const [pages, setPages] = useState<Pages | null>(null);
  const key = `${server}|${item ?? ""}|${stamp}`;
  const offset = asking?.key === key ? asking.offset : 0;

  useEffect(() => {
    if (item === null) return;
    let current = true;
    const settle = (page: MarketOffersPage | null) => {
      if (!current) return;
      setPages((before) => {
        const held = before?.key === key && offset > 0 ? before : null;
        if (page === null) {
          return {
            key,
            answered: held?.answered ?? false,
            offers: held?.offers ?? [],
            planets: held?.planets ?? 0,
            next: held?.next ?? null,
            state: "failed",
          };
        }
        return {
          key,
          answered: true,
          offers: withPage(held?.offers ?? [], page),
          planets: page.planets,
          next: page.next,
          state: page.complete ? "ready" : "failed",
        };
      });
    };
    editorApi.marketOffers(server, item, offset).then(settle, () => settle(null));
    return () => {
      current = false;
    };
  }, [server, item, key, offset, tries]);

  const loaded = pages?.key === key ? pages : null;
  const next = loaded?.next ?? null;
  const reload = () => {
    setPages((before) => before && { ...before, state: "loading" });
    setTries((count) => count + 1);
  };
  return {
    ...shownOffers(loaded, board, nowMs),
    state: loaded?.state ?? "loading",
    more:
      next === null
        ? null
        : () => {
            setPages((before) => before && { ...before, state: "loading" });
            setAsking({ key, offset: next });
          },
    retry: reload,
  };
}
