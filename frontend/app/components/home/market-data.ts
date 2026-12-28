"use client";

import { useEffect, useState } from "react";
import { useLocale } from "next-intl";
import { useServer } from "@/app/components/server/server-store";
import type { Locale } from "@/i18n/locales";
import type { GameServer } from "@/lib/daily-reset";
import { editorApi, type MarketBoardData } from "@/lib/editor-api";

const SHOP_ROWS = 3;

export type MarketStatus = "loading" | "posted" | "empty" | "unreachable";

export interface MarketToday {
  server: GameServer;
  status: MarketStatus;
  data: MarketBoardData | null;
}

export function marketStatus(data: MarketBoardData | null): MarketStatus {
  if (!data) return "unreachable";
  return data.crops.length > 0 || data.shop.length > 0 ? "posted" : "empty";
}

export function useMarketToday(enabled: boolean): MarketToday {
  const locale = useLocale() as Locale;
  const server = useServer();
  const [loaded, setLoaded] = useState<{ server: GameServer; data: MarketBoardData | null } | null>(
    null,
  );

  useEffect(() => {
    if (!enabled) return;
    let current = true;
    editorApi
      .marketBoard(server, locale, SHOP_ROWS)
      .then((data) => {
        if (current) setLoaded({ server, data });
      })
      .catch(() => {
        if (current) setLoaded({ server, data: null });
      });
    return () => {
      current = false;
    };
  }, [enabled, server, locale]);

  const settled = loaded !== null && loaded.server === server;
  return {
    server,
    status: settled ? marketStatus(loaded.data) : "loading",
    data: settled ? loaded.data : null,
  };
}
