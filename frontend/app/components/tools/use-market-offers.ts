"use client";

import { useEffect, useState } from "react";
import type { PlanetOffer } from "@/app/components/tools/MarketParts";
import type { GameServer } from "@/lib/daily-reset";
import { ApiError, editorApi, type MarketOffersPage } from "@/lib/editor-api";
import { currentOffers } from "@/lib/market-live";

export const RETRY_ONCE_AFTER_MS = 4_000;

export interface MarketOffers {
  offers: readonly PlanetOffer[];
  planets: number;
  state: "loading" | "ready" | "failed";
  retrying: boolean;
  more: (() => void) | null;
  retry: () => void;
}

interface OfferList {
  offers: readonly PlanetOffer[];
  planets: number;
}

export interface Pages extends OfferList {
  key: string;
  answered: boolean;
  next: number | null;
  state: MarketOffers["state"];
  retrying: boolean;
}

export function sheetKey(server: GameServer, item: string | null, opened: string, until: string): string {
  return `${server}|${item ?? ""}|${opened}|${until}`;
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

export function pagesAfter(
  before: Pages | null,
  key: string,
  offset: number,
  page: MarketOffersPage | null,
  mayRetry: boolean,
): Pages {
  const same = before?.key === key ? before : null;
  const held = offset > 0 ? same : null;
  const retrying = mayRetry && (same?.retrying ?? false);
  if (page === null) {
    return {
      key,
      answered: held?.answered ?? false,
      offers: held?.offers ?? [],
      planets: held?.planets ?? 0,
      next: held?.next ?? null,
      state: mayRetry ? "loading" : "failed",
      retrying,
    };
  }
  return {
    key,
    answered: true,
    offers: withPage(held?.offers ?? [], page),
    planets: page.planets,
    next: page.next,
    state: page.complete ? "ready" : mayRetry ? "loading" : "failed",
    retrying: !page.complete && retrying,
  };
}

export async function askTwice(
  ask: () => Promise<MarketOffersPage>,
  settle: (page: MarketOffersPage | null, mayRetry: boolean) => void,
  pause: () => Promise<void>,
  wanted: () => boolean = () => true,
): Promise<void> {
  for (const mayRetry of [true, false]) {
    if (!wanted()) return;
    try {
      const page = await ask();
      settle(page, mayRetry && !page.complete);
      if (page.complete) return;
    } catch (error) {
      const refused = error instanceof ApiError && error.status < 500;
      settle(null, mayRetry && !refused);
      if (refused) return;
    }
    if (mayRetry) await pause();
  }
}

export function useMarketOffers(
  server: GameServer,
  item: string | null,
  reloads: number,
  until: string,
  board: OfferList | undefined,
  nowMs: number | null,
): MarketOffers {
  const [tries, setTries] = useState(0);
  const [asking, setAsking] = useState<{ key: string; offset: number } | null>(null);
  const [pages, setPages] = useState<Pages | null>(null);
  const [opened, setOpened] = useState({ item, times: 0 });
  if (opened.item !== item) setOpened({ item, times: opened.times + 1 });
  const key = sheetKey(server, item, `${reloads}.${opened.times}`, until);
  const offset = asking?.key === key ? asking.offset : 0;

  useEffect(() => {
    if (item === null) return;
    let current = true;
    let timer = 0;
    void askTwice(
      () => editorApi.marketOffers(server, item, offset),
      (page, mayRetry) => {
        if (current) setPages((before) => pagesAfter(before, key, offset, page, mayRetry));
      },
      () => new Promise((resolve) => (timer = window.setTimeout(resolve, RETRY_ONCE_AFTER_MS))),
      () => current,
    );
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [server, item, key, offset, tries]);

  const loaded = pages?.key === key ? pages : null;
  const next = loaded?.next ?? null;
  const reload = () => {
    setPages((before) => before && { ...before, state: "loading", retrying: true });
    setTries((count) => count + 1);
  };
  return {
    ...shownOffers(loaded, board, nowMs),
    state: loaded?.state ?? "loading",
    retrying: loaded?.retrying ?? false,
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
