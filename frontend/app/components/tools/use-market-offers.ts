"use client";

import { useEffect, useState } from "react";
import type { PlanetOffer } from "@/app/components/tools/MarketParts";
import type { GameServer } from "@/lib/daily-reset";
import { editorApi, type MarketOffersPage } from "@/lib/editor-api";

export interface MarketOffers {
  offers: readonly PlanetOffer[];
  planets: number;
  state: "loading" | "ready" | "failed";
  more: (() => void) | null;
  retry: () => void;
}

interface Pages {
  key: string;
  offers: readonly PlanetOffer[];
  planets: number;
  next: number | null;
  state: MarketOffers["state"];
}

export function withPage(held: readonly PlanetOffer[], page: Pick<MarketOffersPage, "offers">): PlanetOffer[] {
  const shown = new Set(held.map((offer) => offer.starCode));
  return [...held, ...page.offers.filter((offer) => !shown.has(offer.starCode))];
}

export function useMarketOffers(
  server: GameServer,
  item: string | null,
  stamp: number,
  board: { offers: readonly PlanetOffer[]; planets: number } | undefined,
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
            offers: held?.offers ?? [],
            planets: held?.planets ?? 0,
            next: held?.next ?? null,
            state: "failed",
          };
        }
        return {
          key,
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
    offers: loaded && loaded.offers.length > 0 ? loaded.offers : (board?.offers ?? []),
    planets: loaded?.planets || (board?.planets ?? 0),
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
